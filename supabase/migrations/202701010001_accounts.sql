-- Customer accounts: profile, addresses, saved pieces, order history, returns and invoices. Only adds to what is there.

---------------------------------------------------------------- what a customer keeps
create table public.customer_profiles (user_id uuid primary key references auth.users(id) on delete cascade, name text not null default '' check (length(name) <= 100), phone text not null default '' check (phone ~ '^([6-9][0-9]{9})?$'), updated_at timestamptz not null default now());
create table public.addresses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, name text not null check (length(btrim(name)) between 2 and 100), phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  address text not null check (length(btrim(address)) between 8 and 300), city text not null check (length(btrim(city)) between 2 and 80), state text not null check (length(state) between 2 and 60), pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'), created_at timestamptz not null default now()
);
create index addresses_user_idx on public.addresses(user_id, created_at desc);
create table public.wishlist_items (user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, product_id uuid not null references public.products(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, product_id));
create index wishlist_items_product_idx on public.wishlist_items(product_id);
create function public.address_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 1));
  if (select count(*) from public.addresses where user_id = new.user_id) >= 10 then raise exception 'You can keep up to 10 addresses. Remove one first.'; end if;
  return new;
end $$;
create trigger addresses_limit before insert on public.addresses for each row execute function public.address_limit();

---------------------------------------------------------------- returns
create table public.return_requests (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, item_id uuid not null unique references public.store_order_items(id) on delete cascade, user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('refund', 'exchange')), reason text not null check (length(reason) between 2 and 80), details text check (length(details) <= 500),
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined', 'received', 'done')), staff_note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index return_requests_order_idx on public.return_requests(order_id);
create index return_requests_user_idx on public.return_requests(user_id);
-- The day of delivery is set once. Before, any later change to a delivered piece started its return period again.
create or replace function public.order_item_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and current_setting('kc.reopen', true) is distinct from 'on' and not exists (select 1 from public.order_status_transitions where from_status = old.status and to_status = new.status) then
    raise exception 'An item that is % cannot become %.', replace(old.status, '_', ' '), replace(new.status, '_', ' '); end if;
  new.updated_at := now(); if new.status = 'delivered' and old.status not in ('delivered', 'return_requested') then new.delivered_at := now(); end if;
  return new;
end $$;
create function public.return_until(i public.store_order_items) returns timestamptz language sql stable set search_path = '' as $$ select case when i.status = 'delivered' and i.return_days > 0 then i.delivered_at + make_interval(days => i.return_days) end $$;
create function public.request_return(p_item uuid, p_kind text, p_reason text, p_details text default null) returns void language plpgsql security definer set search_path = '' as $$
declare it public.store_order_items%rowtype; until timestamptz;
begin
  select i.* into it from public.store_order_items i join public.store_orders o on o.id = i.order_id where i.id = p_item and o.user_id = auth.uid() for update of i;
  if it.id is null then raise exception 'That piece is not in your orders.'; end if;
  if exists (select 1 from public.return_requests where item_id = p_item) then raise exception 'You have already asked about this piece.'; end if;
  until := public.return_until(it);
  if until is null or until < now() then raise exception 'The time to return this piece is over.'; end if;
  insert into public.return_requests(order_id, item_id, user_id, kind, reason, details) values (it.order_id, it.id, auth.uid(), p_kind, trim(p_reason), nullif(trim(p_details), ''));
  update public.store_order_items set status = 'return_requested' where id = p_item;
end $$;
create function public.decide_return(p_id uuid, p_approve boolean, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare r public.return_requests%rowtype;
begin
  perform public.require_perm('orders');
  if not p_approve and length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Tell the customer why.'; end if;
  update public.return_requests set status = case when p_approve then 'approved' else 'declined' end, staff_note = nullif(left(trim(p_note), 300), ''), updated_at = now() where id = p_id and status = 'requested' returning * into r;
  if r.id is null then raise exception 'This return has already been answered.'; end if;
  update public.store_order_items set status = case when p_approve then 'return_approved' else 'delivered' end where id = r.item_id;
end $$;
-- The piece is back. The money goes back through the usual refund, or a new piece is sent.
create function public.receive_return(p_id uuid, p_restock boolean, p_refund boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.return_requests%rowtype; it public.store_order_items%rowtype; n bigint;
begin
  perform public.require_perm('orders');
  update public.return_requests set status = case when p_refund then 'done' else 'received' end, kind = case when p_refund then 'refund' else 'exchange' end, updated_at = now() where id = p_id and status = 'approved' returning * into r;
  if r.id is null then raise exception 'This return is not waiting for a parcel.'; end if;
  update public.store_order_items set status = 'returned' where id = r.item_id returning * into it;
  select order_number into n from public.store_orders where id = r.order_id;
  if p_restock and it.product_id is not null then perform public.move_stock(it.product_id, it.variant_id, it.quantity, 'Returned from order ' || n, 'return', r.order_id); end if;
  if p_refund then
    perform public.item_refund(it.id, 'Returned');
    if exists (select 1 from public.refunds where item_id = it.id) then update public.store_order_items set status = 'refund_processing' where id = it.id; end if;
  end if;
end $$;
create function public.send_exchange(p_id uuid, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.return_requests%rowtype; it public.store_order_items%rowtype; n bigint;
begin
  perform public.require_perm('orders');
  if length(trim(coalesce(p_note, ''))) < 4 then raise exception 'Enter the courier and tracking number.'; end if;
  update public.return_requests set status = 'done', staff_note = left(trim(p_note), 300), updated_at = now() where id = p_id and status = 'received' returning * into r;
  if r.id is null then raise exception 'This exchange is already done.'; end if;
  update public.store_order_items set status = 'replaced' where id = r.item_id returning * into it;
  select order_number into n from public.store_orders where id = r.order_id;
  if it.product_id is null or public.move_stock(it.product_id, it.variant_id, -it.quantity, 'Exchange for order ' || n, 'exchange', r.order_id) is null then raise exception 'There is none left in stock to send.'; end if;
end $$;

---------------------------------------------------------------- invoices
-- One per order, numbered without gaps in each financial year. It keeps the details as they were on the day it was made.
insert into public.store_settings(key, value) values ('business', '{"name":"Kurinji Creations","address":"","state":"Tamil Nadu","gstin":""}');
create table public.invoice_counters (year text primary key, last int not null);
create table public.invoices (order_id uuid primary key references public.store_orders(id) on delete restrict, number text not null unique, issued_at timestamptz not null default now(), data jsonb not null);
create function public.issue_invoice(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o public.store_orders%rowtype; d date := (now() at time zone 'Asia/Kolkata')::date; y int; fy text; n int;
begin
  select * into o from public.store_orders where id = p_order for update;
  if o.id is null or exists (select 1 from public.invoices where order_id = p_order) then return; end if;
  y := extract(year from d)::int - case when extract(month from d) < 4 then 1 else 0 end; fy := right(y::text, 2) || '-' || right((y + 1)::text, 2);
  insert into public.invoice_counters as c values (fy, 1) on conflict (year) do update set last = c.last + 1 returning last into n;
  insert into public.invoices(order_id, number, data) values (p_order, 'KC/' || fy || '/' || lpad(n::text, greatest(4, length(n::text)), '0'), jsonb_build_object(
    'seller', (select value from public.store_settings where key = 'business'), 'buyer', jsonb_build_object('name', o.customer_name, 'address', o.address, 'state', o.shipping_address->>'state'),
    'delivery_paise', o.shipping_paise, 'cod_fee_paise', o.cod_fee_paise,
    'lines', (select jsonb_agg(jsonb_build_object('name', i.name, 'variant', i.variant_title, 'hsn', i.hsn_code, 'gst_bps', i.gst_bps, 'quantity', i.quantity, 'net_paise', i.net_paise) order by i.name, i.id) from public.store_order_items i where i.order_id = p_order and i.status <> 'cancelled')));
end $$;
create or replace function public.create_shipment(p_items uuid[], p_courier text, p_tracking text, p_url text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare oid uuid; ship uuid;
begin
  perform public.require_perm('orders');
  if (select count(distinct order_id) from public.store_order_items where id = any(p_items)) <> 1 then raise exception 'A parcel holds pieces from one order.'; end if;
  if length(trim(coalesce(p_courier, ''))) < 2 or length(trim(coalesce(p_tracking, ''))) < 4 then raise exception 'Enter the courier and tracking number from the receipt.'; end if;
  if exists (select 1 from public.store_order_items where id = any(p_items) and status <> 'packed') then raise exception 'Pack every piece first.'; end if;
  select order_id into oid from public.store_order_items where id = p_items[1];
  insert into public.shipments(order_id, courier, tracking_number, tracking_url) values (oid, trim(p_courier), trim(p_tracking), nullif(trim(p_url), '')) returning id into ship;
  insert into public.shipment_items select ship, unnest(p_items);
  perform set_config('kc.note', trim(p_courier) || ' ' || trim(p_tracking), true);
  update public.store_order_items set status = 'shipped' where id = any(p_items);
  perform set_config('kc.note', '', true);
  perform public.issue_invoice(oid);
  return ship;
end $$;

create or replace function public.save_product(p_id uuid, p jsonb) returns text language plpgsql security invoker set search_path = '' as $$
declare r public.products%rowtype; x jsonb; n int := 0; pid uuid := p_id; base text; delta int;
begin
  if not public.has_perm('catalogue') then raise exception 'Only shop staff can save products.' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p->'images', '[]')) = 0 then raise exception 'Add at least one photo.'; end if;
  r := jsonb_populate_record(null::public.products, p);
  if pid is null then
    base := coalesce(nullif(left(public.make_slug(r.name), 60), ''), 'piece'); r.slug := base;
    while exists (select 1 from public.products where slug = r.slug) loop n := n + 1; r.slug := base || '-' || (n + 1); end loop;
    insert into public.products (slug, name, price_paise, stock_quantity, position, is_active, approval_status)
      values (r.slug, r.name, r.price_paise, case when jsonb_array_length(coalesce(p->'variants', '[]')) = 0 then coalesce((p->>'stock')::int, 0) else 0 end,
        (select least(0, min(position)) - 1 from public.products), true, 'approved') returning id into pid;
  end if;
  update public.products set name = r.name, category_id = r.category_id, short_description = r.short_description, description = r.description,
    price_paise = r.price_paise, compare_at_price_paise = r.compare_at_price_paise, low_stock_threshold = coalesce(r.low_stock_threshold, 3),
    colour = r.colour, material = r.material, dimensions = r.dimensions, weight_grams = r.weight_grams, care_instructions = r.care_instructions, video_url = r.video_url,
    audience = coalesce(r.audience, 'everyone'), occasions = coalesce(r.occasions, '{}'), tags = coalesce(r.tags, '{}'), size_label = r.size_label,
    gst_bps = coalesce(r.gst_bps, gst_bps), hsn_code = case when p ? 'hsn_code' then r.hsn_code else hsn_code end, return_days = coalesce(r.return_days, return_days),
    -- A sample that becomes a real product stays on show if it was.
    is_active = case when is_sample and not coalesce(r.is_sample, false) then approval_status = 'approved' else is_active end,
    approval_status = case when is_sample and not coalesce(r.is_sample, false) then 'approved' else approval_status end,
    is_sample = is_sample and coalesce(r.is_sample, false)
    where id = pid returning slug into r.slug;
  if not found then raise exception 'That product no longer exists.'; end if;

  delete from public.product_variants v where v.product_id = pid and not exists (select 1 from jsonb_array_elements(coalesce(p->'variants', '[]')) e where e->>'id' = v.id::text);
  n := 0;
  for x in select value from jsonb_array_elements(coalesce(p->'variants', '[]')) loop
    n := n + 1;
    if x->>'id' is null then
      insert into public.product_variants (product_id, colour, size, price_paise, stock_quantity, sort_order) values (pid, x->>'colour', x->>'size', (x->>'price_paise')::int, (x->>'stock')::int, n);
    else
      update public.product_variants set colour = x->>'colour', size = x->>'size', price_paise = (x->>'price_paise')::int, sort_order = n where id = (x->>'id')::uuid and product_id = pid;
      -- Stock moves by the difference, so a sale made while the form was open is not undone.
      delta := (x->>'stock')::int - (x->>'was')::int;
      if delta <> 0 then perform public.adjust_stock(pid, (x->>'id')::uuid, delta, 'Edited in admin'); end if;
    end if;
  end loop;
  if n = 0 and p_id is not null then
    delta := (p->>'stock')::int - (p->>'was')::int;
    if delta <> 0 then perform public.adjust_stock(pid, null, delta, 'Edited in admin'); end if;
  end if;

  delete from public.product_images where product_id = pid;
  insert into public.product_images (product_id, image_url, alt_text, sort_order, is_primary)
    select pid, i.v->>'src', nullif(i.v->>'alt', ''), i.n - 1, i.n = 1 from jsonb_array_elements(p->'images') with ordinality i(v, n);
  return r.slug;
end $$;

---------------------------------------------------------------- order history
create function public.my_orders() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.order_number, 'token', o.access_token, 'created', o.created_at, 'status', o.status, 'payment', o.payment_status, 'held', o.stock_held, 'method', o.payment_method, 'total_paise', o.total_paise,
    'invoice', exists (select 1 from public.invoices v where v.order_id = o.id),
    'parcels', coalesce((select jsonb_agg(jsonb_build_object('courier', s.courier, 'tracking', s.tracking_number, 'url', s.tracking_url, 'status', s.status) order by s.created_at) from public.shipments s where s.order_id = o.id), '[]'),
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'product_id', i.product_id, 'variant_id', i.variant_id, 'name', i.name, 'choice', i.variant_title, 'image', i.image_url, 'quantity', i.quantity, 'status', i.status,
      'return_until', case when r.id is null and public.return_until(i) > now() then public.return_until(i) end, 'return', case when r.id is not null then jsonb_build_object('kind', r.kind, 'status', r.status, 'note', r.staff_note) end) order by i.name, i.id)
      from public.store_order_items i left join public.return_requests r on r.item_id = i.id where i.order_id = o.id)) order by o.created_at desc), '[]')
  from (select * from public.store_orders where user_id = auth.uid() order by created_at desc limit 100) o $$;
-- An order placed without signing in joins an account only with its private link, never by matching an email or phone number.
create function public.claim_order(p_id uuid, p_token uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  update public.store_orders set user_id = auth.uid() where id = p_id and access_token = p_token and user_id is null;
  return found;
end $$;
-- Orders stay for the shop's records, without the account.
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if public.has_perm('any') then raise exception 'This account manages the shop, so it cannot be deleted here.'; end if;
  delete from auth.users where id = auth.uid();
end $$;

---------------------------------------------------------------- who may read and change what
do $$ declare t text; begin
  foreach t in array array['customer_profiles', 'addresses', 'wishlist_items', 'return_requests', 'invoice_counters', 'invoices'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); execute format('grant all on public.%I to service_role', t); end loop;
  foreach t in array array['customer_profiles', 'addresses', 'wishlist_items'] loop
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t); execute format('grant select, insert, update, delete on public.%I to authenticated', t); end loop;
end $$;
create policy "admins read" on public.return_requests for select to authenticated using ((select public.has_perm('orders')));
create policy "admins read" on public.invoices for select to authenticated using ((select public.has_perm('orders')));
grant select on public.return_requests, public.invoices to authenticated;

revoke all on function public.address_limit(), public.return_until(public.store_order_items), public.request_return(uuid, text, text, text), public.decide_return(uuid, boolean, text), public.receive_return(uuid, boolean, boolean), public.send_exchange(uuid, text), public.issue_invoice(uuid), public.my_orders(), public.claim_order(uuid, uuid), public.delete_my_account() from public, anon, authenticated;
grant execute on function public.address_limit(), public.return_until(public.store_order_items), public.request_return(uuid, text, text, text), public.decide_return(uuid, boolean, text), public.receive_return(uuid, boolean, boolean), public.send_exchange(uuid, text), public.issue_invoice(uuid), public.my_orders(), public.claim_order(uuid, uuid), public.delete_my_account() to service_role;
grant execute on function public.request_return(uuid, text, text, text), public.decide_return(uuid, boolean, text), public.receive_return(uuid, boolean, boolean), public.send_exchange(uuid, text), public.my_orders(), public.claim_order(uuid, uuid), public.delete_my_account() to authenticated;
