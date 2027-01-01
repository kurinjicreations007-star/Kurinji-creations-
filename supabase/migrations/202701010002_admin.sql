-- The full admin: staff roles, delivery zones, parcels that come back, order notes, reviews, home page and sales figures.

-- Changes one part of a function that is already there, and stops if that part is not found exactly once.
create function pg_temp.patch(fn regprocedure, old text, new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(fn);
begin
  if (length(d) - length(replace(d, old, ''))) / length(old) <> 1 then raise exception 'Cannot change %: "%" is not there once.', fn, old; end if;
  execute replace(d, old, new);
end $$;

---------------------------------------------------------------- staff and what each role may do
alter table public.store_admins add column role text not null default 'owner' check (role in ('owner', 'manager', 'support', 'warehouse'));
-- src/app/admin/db.ts holds the same list, to show each person only what they can use. This one decides.
create or replace function public.has_perm(p text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.store_admins where user_id = auth.uid() and (p = 'any' or case role when 'owner' then true
    when 'manager' then p in ('catalogue', 'stock', 'orders', 'fulfil', 'care', 'refunds', 'reports')
    when 'support' then p in ('orders', 'care')
    when 'warehouse' then p in ('orders', 'fulfil', 'stock') else false end)) $$;
create function public.list_staff() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_perm('team');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.user_id, 'email', u.email, 'role', a.role, 'you', a.user_id = auth.uid()) order by a.created_at), '[]') from public.store_admins a join auth.users u on u.id = a.user_id);
end $$;
-- p_role null takes the access away. One owner always stays.
create function public.set_staff(p_email text, p_role text) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  perform public.require_perm('team');
  lock table public.store_admins in share row exclusive mode;
  select id into who from auth.users where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null;
  if who is null then raise exception 'Nobody has a confirmed account with that email. Ask them to create one on the account page first.'; end if;
  if p_role is null then delete from public.store_admins where user_id = who;
  else insert into public.store_admins(user_id, role) values (who, p_role) on conflict (user_id) do update set role = excluded.role; end if;
  if not exists (select 1 from public.store_admins where role = 'owner') then raise exception 'The shop needs at least one owner.'; end if;
end $$;
select pg_temp.patch('public.adjust_stock(uuid,uuid,int,text)', 'has_perm(''catalogue'')', 'has_perm(''stock'')');
select pg_temp.patch(f::regprocedure, 'require_perm(''orders'')', 'require_perm(''fulfil'')') from unnest(array['public.advance_order_item(uuid,text,text)', 'public.create_shipment(uuid[],text,text,text)', 'public.update_shipment(uuid,text,text)', 'public.receive_return(uuid,boolean,boolean)', 'public.send_exchange(uuid,text)']) f;
select pg_temp.patch(f::regprocedure, 'require_perm(''orders'')', 'require_perm(''care'')') from unnest(array['public.cancel_order_item(uuid,text)', 'public.decide_return(uuid,boolean,text)']) f;

---------------------------------------------------------------- products: details for each type, and words for search engines
alter table public.product_categories add column attributes text[] not null default '{}' check (cardinality(attributes) <= 12);
alter table public.products add column seo_title text check (length(seo_title) <= 70), add column seo_description text check (length(seo_description) <= 200), add constraint products_specs_object check (jsonb_typeof(specs) = 'object');
select pg_temp.patch('public.shop_catalogue()', '''sample'', p.is_sample,', '''sample'', p.is_sample, ''seo_title'', p.seo_title, ''seo_description'', p.seo_description,');
-- A spreadsheet can add a product before its photos. It stays hidden until someone adds them.
select pg_temp.patch('public.save_product(uuid,jsonb)', '= 0 then raise exception ''Add at least one photo.''', '= 0 and not coalesce((p->>''draft'')::boolean, false) then raise exception ''Add at least one photo.''');
select pg_temp.patch('public.save_product(uuid,jsonb)', 'from public.products), true, ''approved'')', 'from public.products), jsonb_array_length(coalesce(p->''images'', ''[]'')) > 0, ''approved'')');
select pg_temp.patch('public.save_product(uuid,jsonb)', 'is_sample = is_sample and coalesce(r.is_sample, false)', 'is_sample = is_sample and coalesce(r.is_sample, false), specs = case when p ? ''specs'' then r.specs else specs end, seo_title = case when p ? ''seo_title'' then r.seo_title else seo_title end, seo_description = case when p ? ''seo_description'' then r.seo_description else seo_description end');

---------------------------------------------------------------- delivery zones: an area can have its own charge
alter table public.serviceable_pincodes add column charge_paise int check (charge_paise >= 0);
select pg_temp.patch('public.check_pincode(text)', '''express'', r.express,', '''express'', r.express, ''charge_paise'', r.charge_paise,');
select pg_temp.patch('public.price_cart(jsonb,uuid,text)', 'shipping := coalesce((ship->>''standard_paise'')::int, 0)', 'shipping := coalesce((pin->>''charge_paise'')::int, (ship->>''standard_paise'')::int, 0)');
select pg_temp.patch('public.price_cart(jsonb,uuid,text)', '''standard_paise'', ship->''standard_paise''', '''standard_paise'', coalesce((pin->>''charge_paise'')::int, (ship->>''standard_paise'')::int, 0)');

---------------------------------------------------------------- orders: notes for staff, and parcels that could not be delivered
create table public.order_notes (id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, body text not null check (length(btrim(body)) between 1 and 1000), author text not null default coalesce(auth.jwt()->>'email', 'staff'), created_at timestamptz not null default now());
create index order_notes_order_idx on public.order_notes(order_id, created_at);
alter table public.shipments drop constraint shipments_status_check, add constraint shipments_status_check check (status in ('shipped', 'delivered', 'returned'));
insert into public.order_status_transitions values ('shipped', 'returned');
create function public.parcel_came_back(p_id uuid, p_reason text, p_restock boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s public.shipments%rowtype; o public.store_orders%rowtype; it record; gone int := 0;
begin
  perform public.require_perm('fulfil');
  select * into o from public.store_orders where id = (select order_id from public.shipments where id = p_id) for update;
  select * into s from public.shipments where id = p_id for update;
  if s.id is null or s.status <> 'shipped' then raise exception 'This parcel cannot be changed.'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Record why it came back.'; end if;
  update public.shipments set status = 'returned', proof_note = left(trim(p_reason), 300), updated_at = now() where id = p_id;
  perform set_config('kc.note', left(trim(p_reason), 300), true);
  for it in select i.* from public.store_order_items i join public.shipment_items x on x.item_id = i.id where x.shipment_id = p_id and i.status = 'shipped' order by i.product_id loop
    update public.store_order_items set status = 'returned' where id = it.id; gone := gone + it.net_paise;
    if p_restock and it.product_id is not null then perform public.move_stock(it.product_id, it.variant_id, it.quantity, 'Not delivered, order ' || o.order_number, 'return', o.id); end if;
    perform public.item_refund(it.id, 'Not delivered');
    if exists (select 1 from public.refunds where item_id = it.id) then update public.store_order_items set status = 'refund_processing' where id = it.id; end if;
  end loop;
  perform set_config('kc.note', '', true);
  if o.payment_status = 'cod_due' then
    if exists (select 1 from public.store_order_items where order_id = o.id and status in ('confirmed', 'processing', 'packed', 'shipped', 'delivered')) then
      update public.store_orders set total_paise = total_paise - gone where id = o.id returning * into o;
      -- The rest was delivered earlier, so its money has been collected.
      if not exists (select 1 from public.store_order_items where order_id = o.id and status in ('confirmed', 'processing', 'packed', 'shipped')) then
        insert into public.payment_transactions(order_id, provider, kind, provider_ref, amount_paise) values (o.id, 'cod', 'cod_collected', o.id::text, o.total_paise) on conflict do nothing;
        update public.store_orders set payment_status = 'paid' where id = o.id;
      end if;
    else perform public.release_coupon(o.id); update public.store_orders set payment_status = 'cancelled', stock_held = false, total_paise = 0 where id = o.id; end if;
  end if;
end $$;

---------------------------------------------------------------- customers
-- One line for each mobile number that ordered, then the accounts that have not ordered yet.
create function public.list_customers(p_find text default '') returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(trim(coalesce(p_find, '')));
begin
  perform public.require_perm('care');
  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.last desc), '[]') from (select * from (
      select (array_agg(o.customer_name order by o.created_at desc))[1] name, o.phone, (array_agg(o.email order by o.created_at desc) filter (where o.email is not null))[1] email, bool_or(o.user_id is not null) account,
        count(*) filter (where o.status <> 'cancelled') orders, coalesce(sum(o.total_paise - coalesce((select sum(amount_paise) from public.refunds r where r.order_id = o.id and r.status = 'processed' and r.reason <> 'Paid twice'), 0)) filter (where o.payment_status in ('paid', 'partially_refunded', 'refunded')), 0) spent, max(o.created_at) last
      from public.store_orders o group by o.phone
      union all
      select coalesce(nullif(f.name, ''), u.raw_user_meta_data->>'full_name', ''), coalesce(nullif(f.phone, ''), public.phone10(u.phone)), u.email, true, 0, 0, u.created_at
      from auth.users u left join public.customer_profiles f on f.user_id = u.id where not exists (select 1 from public.store_orders o where o.user_id = u.id) and not exists (select 1 from public.store_admins a where a.user_id = u.id)
    ) every where q = '' or position(q in lower(concat_ws(' ', every.name, every.phone, every.email))) > 0 order by every.last desc limit 200) c);
end $$;

---------------------------------------------------------------- reviews and questions
-- A review needs a delivered piece behind it, and is shown once staff have read it. Staff can hide and answer, never rewrite or delete.
alter table public.product_reviews drop constraint product_reviews_status_check, add constraint product_reviews_status_check check (status in ('pending', 'published', 'hidden')), alter column status set default 'pending';
create function public.write_review(p_item uuid, p_rating int, p_title text, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare it record;
begin
  select i.*, o.customer_name into it from public.store_order_items i join public.store_orders o on o.id = i.order_id where i.id = p_item and o.user_id = auth.uid();
  if it.id is null or it.delivered_at is null or it.product_id is null then raise exception 'You can review a piece once it is delivered.'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Choose from 1 to 5 stars.'; end if;
  insert into public.product_reviews(product_id, user_id, item_id, author, rating, title, body) values (it.product_id, auth.uid(), p_item, left(split_part(trim(it.customer_name), ' ', 1), 40), p_rating, nullif(left(trim(p_title), 80), ''), nullif(left(trim(p_body), 1500), '')) on conflict (item_id) do nothing;
  if not found then raise exception 'You have already reviewed this piece.'; end if;
end $$;
create function public.ask_question(p_product uuid, p_question text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to ask a question.'; end if;
  if length(trim(coalesce(p_question, ''))) not between 5 and 300 then raise exception 'Write your question in 5 to 300 letters.'; end if;
  if not exists (select 1 from public.products where id = p_product and approval_status = 'approved' and (is_active or is_sample)) then raise exception 'That piece is no longer in the shop.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 2));
  if (select count(*) from public.product_questions where user_id = auth.uid() and answer is null and not is_hidden) >= 5 then raise exception 'We will answer your earlier questions first.'; end if;
  insert into public.product_questions(product_id, user_id, question) values (p_product, auth.uid(), trim(p_question));
end $$;
select pg_temp.patch('public.my_orders()', '''quantity'', i.quantity, ''status'', i.status,', '''quantity'', i.quantity, ''status'', i.status, ''can_review'', i.delivered_at is not null and i.product_id is not null and not exists (select 1 from public.product_reviews w where w.item_id = i.id),');

---------------------------------------------------------------- home page
insert into public.store_settings(key, value) values ('home', '{"headline":"Jewellery in sapphire blue and silver","text":"Lotus petals, twin strands and blue stones, for every day and for the days you dress up.","announcement":""}');
create table public.banners (
  id uuid primary key default gen_random_uuid(), title text not null check (length(btrim(title)) between 2 and 80), body text check (length(body) <= 200), image_url text not null, link text not null default '/shop' check (link ~ '^/([^/\\].*)?$'), button text not null default 'Shop now' check (length(btrim(button)) between 2 and 40),
  starts_on date, ends_on date, is_active boolean not null default true, sort_order int not null default 0, created_at timestamptz not null default now(), check (ends_on >= starts_on)
);

---------------------------------------------------------------- figures
-- Only totals for each day. Nothing about the visitor is kept.
create table public.shop_visits (day date, kind text check (kind in ('visit', 'bag', 'checkout', 'whatsapp')), count int not null default 0, primary key (day, kind));
create function public.count_visit(p_kind text) returns void language sql security definer set search_path = '' as $$
  insert into public.shop_visits as v values ((now() at time zone 'Asia/Kolkata')::date, p_kind, 1) on conflict (day, kind) do update set count = v.count + 1 $$;
create function public.shop_report(p_days int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n int := least(greatest(coalesce(p_days, 30), 1), 365); today date := (now() at time zone 'Asia/Kolkata')::date; first date := (now() at time zone 'Asia/Kolkata')::date - least(greatest(coalesce(p_days, 30), 1), 365) + 1;
begin
  perform public.require_perm('reports');
  return (with sold as (select o.*, (o.created_at at time zone 'Asia/Kolkata')::date d from public.store_orders o where o.status <> 'cancelled' and o.payment_status in ('paid', 'cod_due', 'partially_refunded', 'refunded') and o.created_at >= (first - n)::timestamp at time zone 'Asia/Kolkata'),
  low as (select p.id, p.name, nullif(concat_ws(', ', v.colour, v.size), '') choice, coalesce(v.stock_quantity, p.stock_quantity) left_ from public.products p left join public.product_variants v on v.product_id = p.id and v.is_active where p.is_active and not p.is_sample and coalesce(v.stock_quantity, p.stock_quantity) <= p.low_stock_threshold)
  select jsonb_build_object(
    'days', (select jsonb_agg(jsonb_build_object('day', g::date, 'sales', coalesce(s.t, 0), 'orders', coalesce(s.c, 0)) order by g) from generate_series(first::timestamp, today::timestamp, interval '1 day') g left join (select d, sum(total_paise) t, count(*) c from sold group by d) s on s.d = g::date),
    'before', (select jsonb_build_object('sales', coalesce(sum(total_paise), 0), 'orders', count(*)) from sold where d < first),
    'refunded', (select coalesce(sum(amount_paise), 0) from public.refunds where status = 'processed' and (processed_at at time zone 'Asia/Kolkata')::date >= first),
    'visits', (select coalesce(jsonb_object_agg(kind, c), '{}') from (select kind, sum(count) c from public.shop_visits where day >= first group by kind) v),
    'unpaid', (select count(*) from public.store_orders where payment_method = 'razorpay' and payment_status = 'cancelled' and razorpay_payment_id is null and (created_at at time zone 'Asia/Kolkata')::date >= first),
    'top', (select coalesce(jsonb_agg(to_jsonb(t) order by t.pieces desc, t.sales desc), '[]') from (select i.name, sum(i.quantity) pieces, sum(i.net_paise) sales from public.store_order_items i join sold s on s.id = i.order_id where s.d >= first and i.status <> 'cancelled' group by i.name order by 2 desc, 3 desc limit 5) t),
    'low', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'choice', l.choice, 'left', l.left_) order by l.left_, l.name), '[]') from (select * from low order by left_, name limit 20) l), 'low_count', (select count(*) from low),
    'todo', jsonb_build_object(
      'pack', (select count(*) from public.store_orders where status in ('new', 'confirmed', 'processing', 'packed') and payment_status not in ('pending', 'failed')),
      'returns', (select count(*) from public.return_requests where status in ('requested', 'received')), 'refunds', (select count(*) from public.refunds where status in ('pending', 'failed')),
      'reviews', (select count(*) from public.product_reviews where status = 'pending'), 'questions', (select count(*) from public.product_questions where answer is null and not is_hidden))));
end $$;

---------------------------------------------------------------- who may read and change what
do $$ declare t text; begin
  foreach t in array array['order_notes', 'banners', 'shop_visits'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); execute format('grant all on public.%I to service_role', t); end loop;
  foreach t in array array['products', 'product_images', 'product_variants'] loop execute format('create policy "staff read" on public.%I for select to authenticated using ((select public.has_perm(''any'')))', t); end loop;
  foreach t in array array['product_reviews', 'product_questions'] loop
    execute format('drop policy "admins manage" on public.%I', t); execute format('revoke insert, update, delete on public.%I from authenticated', t);
    execute format('create policy "staff read" on public.%I for select to authenticated using ((select public.has_perm(''care'')))', t); execute format('create policy "staff answer" on public.%I for update to authenticated using ((select public.has_perm(''care''))) with check ((select public.has_perm(''care'')))', t); end loop;
end $$;
grant update (status, seller_reply) on public.product_reviews to authenticated;
grant update (answer, answered_at, is_hidden) on public.product_questions to authenticated;
drop policy "admins manage" on public.serviceable_pincodes;
create policy "owners manage" on public.serviceable_pincodes for all to authenticated using ((select public.has_perm('finance'))) with check ((select public.has_perm('finance')));
drop policy "admins read" on public.payment_transactions; create policy "staff read" on public.payment_transactions for select to authenticated using ((select public.has_perm('refunds')));
drop policy "admins read" on public.store_inventory_logs; create policy "staff read" on public.store_inventory_logs for select to authenticated using ((select public.has_perm('stock')));
drop policy "admins change" on public.store_settings;
create policy "staff change" on public.store_settings for update to authenticated using ((select public.has_perm('finance')) or (key = 'home' and (select public.has_perm('catalogue')))) with check ((select public.has_perm('finance')) or (key = 'home' and (select public.has_perm('catalogue'))));
create policy "staff read" on public.order_notes for select to authenticated using ((select public.has_perm('orders')));
create policy "staff write" on public.order_notes for insert to authenticated with check ((select public.has_perm('orders')));
grant select, insert (order_id, body) on public.order_notes to authenticated;
create policy "on show" on public.banners for select to anon, authenticated using (is_active and coalesce(starts_on, '-infinity') <= (now() at time zone 'Asia/Kolkata')::date and coalesce(ends_on, 'infinity') >= (now() at time zone 'Asia/Kolkata')::date);
create policy "admins manage" on public.banners for all to authenticated using ((select public.has_perm('catalogue'))) with check ((select public.has_perm('catalogue')));
grant select on public.banners to anon; grant select, insert, update, delete on public.banners to authenticated;

revoke all on function public.list_staff(), public.set_staff(text, text), public.parcel_came_back(uuid, text, boolean), public.list_customers(text), public.write_review(uuid, int, text, text), public.ask_question(uuid, text), public.count_visit(text), public.shop_report(int) from public, anon, authenticated;
grant execute on function public.list_staff(), public.set_staff(text, text), public.parcel_came_back(uuid, text, boolean), public.list_customers(text), public.write_review(uuid, int, text, text), public.ask_question(uuid, text), public.count_visit(text), public.shop_report(int) to service_role, authenticated;
grant execute on function public.count_visit(text) to anon;
