-- Connecting the shop: policy details, messages to customers, back-in-stock alerts and courier booking.

-- Changes one part of a function that is already there, and stops if that part is not found exactly once.
create function pg_temp.patch(fn regprocedure, old text, new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(fn);
begin
  if (length(d) - length(replace(d, old, ''))) / length(old) <> 1 then raise exception 'Cannot change %: "%" is not there once.', fn, old; end if;
  execute replace(d, old, new);
end $$;

---------------------------------------------------------------- settings. Everyone can read these, so nothing secret goes here
insert into public.store_settings(key, value) values
  ('contact', '{"email":"","phone":"","hours":"","officer":"","officer_title":"","officer_contact":"","return_address":"","return_postage":"","refund_days":null}'),
  ('tracking', '{"ga4":"","pixel":""}');
select pg_temp.patch('public.shop_catalogue()', '''sample'', p.is_sample,', '''sample'', p.is_sample, ''returns'', p.return_days,');

---------------------------------------------------------------- messages waiting to be sent
-- The database writes down what has to be said, in the same step as the change itself. The server sends it, so a slow mail service never holds up an order.
create table public.outgoing_messages (
  id uuid primary key default gen_random_uuid(), order_id uuid references public.store_orders(id) on delete cascade, kind text not null, ref text not null, channel text not null check (channel in ('email', 'whatsapp')), recipient text not null, data jsonb not null default '{}',
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed')), attempts int not null default 0, error text, provider_ref text, next_at timestamptz not null default now(), claimed_at timestamptz, created_at timestamptz not null default now(),
  unique (kind, ref, channel, recipient)
);
create index outgoing_messages_waiting_idx on public.outgoing_messages(next_at) where status in ('waiting', 'sending');
create index outgoing_messages_order_idx on public.outgoing_messages(order_id);

-- WhatsApp only when the customer ticked the box at checkout, which is kept with the delivery address.
create function public.tell_customer(p_order uuid, p_kind text, p_ref text, p_data jsonb default '{}') returns void language plpgsql security definer set search_path = '' as $$
declare o public.store_orders%rowtype;
begin
  select * into o from public.store_orders where id = p_order;
  if o.email is not null then insert into public.outgoing_messages(order_id, kind, ref, channel, recipient, data) values (o.id, p_kind, p_ref, 'email', o.email, p_data) on conflict do nothing; end if;
  if o.shipping_address->>'whatsapp' = 'true' and p_kind in ('placed', 'sent', 'delivered', 'cancelled', 'refunded') then
    insert into public.outgoing_messages(order_id, kind, ref, channel, recipient, data) values (o.id, p_kind, p_ref, 'whatsapp', '91' || o.phone, p_data) on conflict do nothing; end if;
end $$;
create function public.tell_shop(p_order uuid, p_kind text, p_ref text) returns void language sql security definer set search_path = '' as $$
  insert into public.outgoing_messages(order_id, kind, ref, channel, recipient) select p_order, p_kind, p_ref, 'email', value->>'email' from public.store_settings where key = 'contact' and value->>'email' <> '' on conflict do nothing $$;

create function public.order_news() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'new' and new.status = 'confirmed' then perform public.tell_customer(new.id, 'placed', new.id::text), public.tell_shop(new.id, 'shop_order', new.id::text);
  elsif new.status = 'cancelled' and old.status in ('confirmed', 'processing', 'packed') then perform public.tell_customer(new.id, 'cancelled', new.id::text);
  -- One reminder after the time to pay ran out, unless they have ordered again since.
  elsif new.payment_status = 'cancelled' and old.payment_status in ('pending', 'failed') and current_setting('kc.note', true) = 'The time to pay was over'
    and not exists (select 1 from public.store_orders x where x.phone = new.phone and x.created_at > new.created_at and x.status <> 'cancelled') then perform public.tell_customer(new.id, 'unpaid', new.id::text); end if;
  return null;
end $$;
create trigger order_news after update of status, payment_status on public.store_orders for each row execute function public.order_news();
create function public.parcel_news() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then perform public.tell_customer(new.order_id, 'sent', new.id::text, jsonb_build_object('courier', new.courier, 'tracking', new.tracking_number, 'url', new.tracking_url));
  elsif new.status = 'delivered' and old.status = 'shipped' then perform public.tell_customer(new.order_id, 'delivered', new.id::text); end if;
  return null;
end $$;
create trigger parcel_news after insert or update of status on public.shipments for each row execute function public.parcel_news();
create function public.refund_news() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'processed' and old.status <> 'processed' then perform public.tell_customer(new.order_id, 'refunded', new.id::text, jsonb_build_object('amount_paise', new.amount_paise)); end if;
  return null;
end $$;
create trigger refund_news after update of status on public.refunds for each row execute function public.refund_news();
create function public.return_news() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then perform public.tell_shop(new.order_id, 'shop_return', new.id::text);
  elsif new.status in ('approved', 'declined') and old.status = 'requested' then
    perform public.tell_customer(new.order_id, 'return_' || new.status, new.id::text, (select jsonb_build_object('piece', i.name, 'note', new.staff_note) from public.store_order_items i where i.id = new.item_id)); end if;
  return null;
end $$;
create trigger return_news after insert or update of status on public.return_requests for each row execute function public.return_news();

---------------------------------------------------------------- telling people when a piece is back
create table public.stock_alerts (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, variant_id uuid references public.product_variants(id) on delete cascade, email text not null check (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' and length(email) <= 200),
  created_at timestamptz not null default now(), unique nulls not distinct (product_id, variant_id, email)
);
create index stock_alerts_variant_idx on public.stock_alerts(variant_id);
create function public.ask_for_stock(p_product uuid, p_variant uuid, p_email text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.products p where p.id = p_product and p.is_active and p.approval_status = 'approved') or (p_variant is not null and not exists (select 1 from public.product_variants v where v.id = p_variant and v.product_id = p_product and v.is_active)) then raise exception 'That piece was not found.'; end if;
  if (select count(*) from public.stock_alerts where email = lower(trim(p_email))) >= 30 then raise exception 'You are waiting for many pieces already.'; end if;
  insert into public.stock_alerts(product_id, variant_id, email) values (p_product, p_variant, lower(trim(p_email))) on conflict do nothing;
end $$;
-- Each request is answered once, then forgotten.
create function public.queue_stock_alerts() returns void language sql security definer set search_path = '' as $$
  with back as (
    delete from public.stock_alerts a using public.products p where p.id = a.product_id and p.is_active and p.approval_status = 'approved'
      and case when a.variant_id is null then p.stock_quantity > 0 else exists (select 1 from public.product_variants v where v.id = a.variant_id and v.is_active and v.stock_quantity > 0) end
    returning a.id, a.email, a.variant_id, p.name, p.slug)
  insert into public.outgoing_messages(kind, ref, channel, recipient, data)
  select 'back', b.id::text, 'email', b.email, jsonb_build_object('name', b.name, 'slug', b.slug, 'variant', b.variant_id, 'choice', (select nullif(concat_ws(', ', v.colour, v.size), '') from public.product_variants v where v.id = b.variant_id)) from back b $$;

-- Hands messages to the server. Nothing older than two days is sent, so switching a service on later does not send old news.
-- An email that got stuck can go again, because the mail service recognises the same id. A WhatsApp message could arrive twice, so it is given up.
create function public.claim_messages(p_channels text[], p_max int default 10) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  update public.outgoing_messages set status = 'failed', error = 'No answer from the service' where status = 'sending' and claimed_at < now() - interval '10 minutes' and (channel = 'whatsapp' or attempts >= 5);
  with pick as (
    select id from public.outgoing_messages where channel = any(p_channels) and created_at > now() - interval '2 days' and ((status = 'waiting' and next_at <= now()) or (status = 'sending' and claimed_at < now() - interval '10 minutes'))
    order by created_at limit p_max for update skip locked),
  mine as (update public.outgoing_messages m set status = 'sending', attempts = m.attempts + 1, claimed_at = now() from pick where m.id = pick.id returning m.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'channel', m.channel, 'to', m.recipient, 'data', m.data, 'order', case when o.id is not null then
      jsonb_build_object('id', o.id, 'token', o.access_token, 'number', o.order_number, 'name', o.customer_name, 'address', o.address, 'total_paise', o.total_paise, 'discount_paise', o.discount_paise, 'shipping_paise', o.shipping_paise, 'cod_fee_paise', o.cod_fee_paise, 'method', o.payment_method, 'payment', o.payment_status,
        'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'choice', i.variant_title, 'quantity', i.quantity, 'paise', i.unit_price_paise * i.quantity) order by i.name, i.id) from public.store_order_items i where i.order_id = o.id)) end)), '[]')
  into r from mine m left join public.store_orders o on o.id = m.order_id;
  return r;
end $$;
create function public.settle_message(p_id uuid, p_ok boolean, p_ref text default null, p_error text default null, p_again boolean default false) returns void language sql security definer set search_path = '' as $$
  update public.outgoing_messages set status = case when p_ok then 'sent' when p_again and attempts < 5 then 'waiting' else 'failed' end, provider_ref = coalesce(p_ref, provider_ref), error = case when p_ok then null else left(p_error, 300) end, next_at = now() + make_interval(mins => 10 * attempts) where id = p_id and status = 'sending' $$;
-- Once a day: what is no longer needed is deleted.
create function public.tidy_up() returns void language sql security definer set search_path = '' as $$
  delete from public.outgoing_messages where created_at < now() - interval '90 days';
  delete from public.stock_alerts where created_at < now() - interval '1 year';
  delete from public.rate_limits where resets_at < now() - interval '1 day' $$;

---------------------------------------------------------------- booking a courier
create table public.courier_bookings (
  order_id uuid primary key references public.store_orders(id) on delete cascade, provider_order_id text, provider_shipment_id text, awb text unique, courier text, label_url text check (label_url ~ '^https://'), error text, busy_since timestamptz, created_at timestamptz not null default now()
);
alter table public.shipments add column news text, add column news_at timestamptz;
create index shipments_tracking_idx on public.shipments(tracking_number);
-- One person books at a time. What an earlier try already reached is kept, so nothing is booked twice.
create function public.claim_booking(p_order uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.courier_bookings%rowtype;
begin
  insert into public.courier_bookings as c (order_id, busy_since) values (p_order, now()) on conflict (order_id) do update set busy_since = now() where c.busy_since is null or c.busy_since < now() - interval '2 minutes' returning * into b;
  return case when b.order_id is not null then to_jsonb(b) end;
end $$;
-- Delivery is recorded in one place, whether staff or the courier reports it.
create function public.parcel_delivered(p_id uuid, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.shipments%rowtype; o public.store_orders%rowtype;
begin
  select * into s from public.shipments where id = p_id for update;
  if s.id is null or s.status <> 'shipped' then raise exception 'This parcel cannot be changed.'; end if;
  update public.shipments set status = 'delivered', proof_note = trim(p_note), updated_at = now() where id = p_id;
  perform set_config('kc.note', trim(p_note), true);
  update public.store_order_items set status = 'delivered' where id in (select item_id from public.shipment_items where shipment_id = p_id);
  perform set_config('kc.note', '', true);
  select * into o from public.store_orders where id = s.order_id for update;
  if o.payment_status = 'cod_due' and not exists (select 1 from public.store_order_items where order_id = o.id and status in ('confirmed', 'processing', 'packed', 'shipped')) then
    insert into public.payment_transactions(order_id, provider, kind, provider_ref, amount_paise) values (o.id, 'cod', 'cod_collected', o.id::text, o.total_paise) on conflict do nothing;
    update public.store_orders set payment_status = 'paid' where id = o.id;
  end if;
end $$;
create or replace function public.update_shipment(p_id uuid, p_status text, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_perm('fulfil');
  if p_status is distinct from 'delivered' then raise exception 'This parcel cannot be changed.'; end if;
  if length(trim(coalesce(p_note, ''))) < 2 then raise exception 'Record who received the parcel.'; end if;
  perform public.parcel_delivered(p_id, p_note);
end $$;
-- What the courier reports. Only a clear "delivered" moves the order on. A parcel on its way back is shown to staff, who decide.
create function public.courier_news(p_awb text, p_status text) returns boolean language plpgsql security definer set search_path = '' as $$
declare s public.shipments%rowtype; v_news text := left(upper(trim(p_status)), 80);
begin
  select h.* into s from public.shipments h join public.courier_bookings b on b.order_id = h.order_id and b.awb = h.tracking_number where b.awb = p_awb for update of h;
  if s.id is null or v_news = '' then return false; end if;
  update public.shipments set news = v_news, news_at = now() where id = s.id;
  if v_news = 'DELIVERED' and s.status = 'shipped' then perform public.parcel_delivered(s.id, 'Reported by the courier'); end if;
  return true;
end $$;

---------------------------------------------------------------- who may read and change what
do $$ declare t text; begin
  foreach t in array array['outgoing_messages', 'stock_alerts', 'courier_bookings'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); execute format('grant all on public.%I to service_role', t); end loop;
  foreach t in array array['outgoing_messages', 'courier_bookings'] loop execute format('create policy "admins read" on public.%I for select to authenticated using ((select public.has_perm(''orders'')))', t); execute format('grant select on public.%I to authenticated', t); end loop;
end $$;
do $$ declare f text; begin
  foreach f in array array['tell_customer(uuid,text,text,jsonb)', 'tell_shop(uuid,text,text)', 'order_news()', 'parcel_news()', 'refund_news()', 'return_news()', 'ask_for_stock(uuid,uuid,text)', 'queue_stock_alerts()', 'claim_messages(text[],int)', 'settle_message(uuid,boolean,text,text,boolean)', 'tidy_up()', 'claim_booking(uuid)', 'parcel_delivered(uuid,text)', 'courier_news(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f); end loop;
end $$;
