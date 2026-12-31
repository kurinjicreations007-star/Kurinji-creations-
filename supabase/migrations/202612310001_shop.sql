-- The whole shop database, for an empty Supabase project. All money is in paise.
-- Row rules decide who may read or change each table; the grants at the end decide what can be reached at all.

---------------------------------------------------------------- people
create table public.store_admins (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
-- Every permission belongs to the shop's admins for now. Asking by name leaves room for roles later.
create function public.has_perm(p text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.store_admins where user_id = auth.uid()) $$;
create function public.phone10(p text) returns text language sql immutable set search_path = '' as $$ select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10) $$;
create function public.make_slug(p text) returns text language sql immutable set search_path = '' as $$ select trim(both '-' from regexp_replace(lower(p), '[^a-z0-9]+', '-', 'g')) $$;
create function public.set_updated_at() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;

---------------------------------------------------------------- products
create table public.product_categories (id uuid primary key default gen_random_uuid(), parent_id uuid references public.product_categories(id) on delete set null, slug text not null unique, name text not null, sort_order int not null default 0);
create table public.products (
  id uuid primary key default gen_random_uuid(), category_id uuid references public.product_categories(id) on delete set null,
  slug text not null unique, name text not null check (length(btrim(name)) between 2 and 120), short_description text, description text,
  price_paise int not null check (price_paise > 0), compare_at_price_paise int, stock_quantity int not null default 0 check (stock_quantity >= 0), low_stock_threshold int not null default 3 check (low_stock_threshold >= 0),
  sku text unique, colour text, material text, size text, dimensions text, weight_grams int check (weight_grams > 0), care_instructions text, warranty text, specs jsonb not null default '{}', video_url text check (video_url ~ '^https://'),
  audience text not null default 'everyone' check (audience in ('everyone', 'women', 'men', 'kids')), occasions text[] not null default '{}', tags text[] not null default '{}', size_label text check (length(size_label) between 1 and 40),
  gst_bps int not null default 0 check (gst_bps between 0 and 4000), hsn_code text, return_days int not null default 7 check (return_days between 0 and 60), cod_allowed boolean not null default true,
  is_active boolean not null default false, approval_status text not null default 'approved' check (approval_status in ('draft', 'approved')), is_sample boolean not null default false, position int not null default 0,
  sold_count int not null default 0, view_count int not null default 0, rating_avg numeric(3,2), rating_count int not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (compare_at_price_paise is null or compare_at_price_paise >= price_paise),
  constraint products_sample_not_for_sale check (not (is_sample and is_active)) -- samples are shown, never sold
);
create index products_category_idx on public.products(category_id);
create table public.product_images (id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, image_url text not null, alt_text text, sort_order int not null default 0, is_primary boolean not null default false);
create index product_images_product_idx on public.product_images(product_id, sort_order);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, colour text, size text, sku text unique, price_paise int check (price_paise > 0),
  stock_quantity int not null default 0 check (stock_quantity >= 0), is_active boolean not null default true, sort_order int not null default 0, check (coalesce(colour, size) is not null)
);
create unique index product_variants_once on public.product_variants(product_id, lower(coalesce(colour, '')), lower(coalesce(size, '')));
create table public.store_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
-- Neutral until the owner sets them: free delivery, no cash on delivery.
insert into public.store_settings(key, value) values
  ('shipping', '{"standard_paise":0,"free_above_paise":null,"express_paise":null}'), ('cod', '{"enabled":false,"fee_paise":0,"max_order_paise":500000}'), ('checkout', '{"hold_minutes":30}');
create table public.serviceable_pincodes (prefix text primary key check (prefix ~ '^[1-9][0-9]{0,5}$'), min_days int not null check (min_days >= 0), max_days int not null, cod boolean not null default true, express boolean not null default false, is_active boolean not null default true, check (max_days >= min_days));
create table public.promo_codes (
  id uuid primary key default gen_random_uuid(), code text not null unique check (code ~ '^[A-Z0-9_-]{3,20}$'), discount_type text not null check (discount_type in ('percent', 'fixed')), discount_value int not null check (discount_value > 0),
  min_order_paise int not null default 0 check (min_order_paise >= 0), max_discount_paise int check (max_discount_paise > 0), usage_limit int check (usage_limit > 0), usage_count int not null default 0, per_customer_limit int check (per_customer_limit > 0),
  first_order_only boolean not null default false, starts_at timestamptz, ends_at timestamptz, is_active boolean not null default true, created_at timestamptz not null default now(), check (discount_type <> 'percent' or discount_value <= 100)
);

---------------------------------------------------------------- orders
create table public.store_orders (
  id uuid primary key default gen_random_uuid(), order_number bigint generated by default as identity (start with 1001) unique, access_token uuid not null default gen_random_uuid(), idempotency_key text unique, user_id uuid references auth.users(id) on delete set null,
  customer_name text not null check (length(btrim(customer_name)) between 2 and 100), phone text not null, email text, address text not null, shipping_address jsonb not null default '{}', customer_note text,
  subtotal_paise int not null check (subtotal_paise >= 0), discount_paise int not null default 0, coupon_code text, shipping_paise int not null default 0, cod_fee_paise int not null default 0, total_paise int not null check (total_paise >= 0),
  payment_method text not null check (payment_method in ('razorpay', 'cod')), delivery_option text not null default 'standard' check (delivery_option in ('standard', 'express')), estimate_min date, estimate_max date,
  status text not null default 'new' check (status in ('new', 'confirmed', 'processing', 'packed', 'shipped', 'delivered', 'cancelled', 'returned')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'cod_due', 'partially_refunded', 'refunded', 'cancelled')),
  stock_held boolean not null default false, hold_expires_at timestamptz, razorpay_order_id text unique, razorpay_payment_id text unique, razorpay_signature text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index store_orders_created_idx on public.store_orders(created_at desc);
create index store_orders_phone_idx on public.store_orders(phone);
create index store_orders_user_idx on public.store_orders(user_id);
create index store_orders_hold_idx on public.store_orders(hold_expires_at) where stock_held and payment_status in ('pending', 'failed');
create table public.store_order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, product_id uuid references public.products(id) on delete set null, variant_id uuid references public.product_variants(id) on delete set null,
  name text not null, variant_title text, image_url text, unit_price_paise int not null, mrp_paise int, quantity int not null check (quantity > 0), discount_paise int not null default 0, net_paise int not null, -- net: what was paid for this line after its share of the discount
  gst_bps int not null default 0, hsn_code text, return_days int not null default 7, status text not null default 'pending', delivered_at timestamptz, updated_at timestamptz not null default now()
);
create index store_order_items_order_idx on public.store_order_items(order_id);
create index store_order_items_product_idx on public.store_order_items(product_id);
create table public.order_status_transitions (from_status text, to_status text, primary key (from_status, to_status));
insert into public.order_status_transitions values
  ('pending','confirmed'),('pending','cancelled'),('confirmed','processing'),('confirmed','packed'),('confirmed','cancelled'),('processing','packed'),('processing','cancelled'),('packed','shipped'),('packed','cancelled'),('shipped','delivered'),
  ('delivered','return_requested'),('return_requested','return_approved'),('return_requested','delivered'),('return_approved','returned'),('returned','refund_processing'),('refund_processing','refunded'),('returned','replaced');
create table public.order_events (id bigint generated always as identity primary key, order_id uuid not null references public.store_orders(id) on delete cascade, item_id uuid references public.store_order_items(id) on delete cascade, status text not null, note text, actor_id uuid, created_at timestamptz not null default now());
create index order_events_order_idx on public.order_events(order_id, id);
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, provider text not null, kind text not null check (kind in ('captured', 'failed', 'refund', 'cod_collected')),
  provider_ref text not null, amount_paise int not null, detail text, created_at timestamptz not null default now(), unique (provider, kind, provider_ref)
);
create index payment_transactions_order_idx on public.payment_transactions(order_id);
create table public.refunds (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, item_id uuid references public.store_order_items(id) on delete set null, amount_paise int not null check (amount_paise > 0), reason text not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'processed', 'failed')), provider_ref text, error text, created_at timestamptz not null default now(), processed_at timestamptz
);
create unique index refunds_one_per_item on public.refunds(item_id) where item_id is not null;
create index refunds_order_idx on public.refunds(order_id);
create table public.shipments (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.store_orders(id) on delete cascade, courier text not null, tracking_number text not null, tracking_url text check (tracking_url ~ '^https://'),
  status text not null default 'shipped' check (status in ('shipped', 'delivered')), proof_note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index shipments_order_idx on public.shipments(order_id);
create table public.shipment_items (shipment_id uuid not null references public.shipments(id) on delete cascade, item_id uuid primary key references public.store_order_items(id) on delete cascade);
create index shipment_items_shipment_idx on public.shipment_items(shipment_id);
create table public.promo_redemptions (order_id uuid primary key references public.store_orders(id) on delete cascade, promo_id uuid not null references public.promo_codes(id) on delete cascade);
create index promo_redemptions_promo_idx on public.promo_redemptions(promo_id);
create table public.store_inventory_logs (
  id bigint generated always as identity primary key, product_id uuid references public.products(id) on delete set null, variant_id uuid references public.product_variants(id) on delete set null, order_id uuid references public.store_orders(id) on delete set null,
  product_name text not null, adjustment int not null, previous_stock int not null, new_stock int not null, reason text not null, event_type text not null, changed_by uuid, created_at timestamptz not null default now()
);
create index store_inventory_logs_product_idx on public.store_inventory_logs(product_id, created_at desc);
create index store_inventory_logs_variant_idx on public.store_inventory_logs(variant_id);
create index store_inventory_logs_order_idx on public.store_inventory_logs(order_id);
create table public.rate_limits (key text primary key, count int not null, resets_at timestamptz not null);

---------------------------------------------------------------- reviews and questions
create table public.product_reviews (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, item_id uuid not null unique references public.store_order_items(id) on delete cascade,
  author text not null, rating int not null check (rating between 1 and 5), title text, body text, photos text[] not null default '{}', status text not null default 'published' check (status in ('published', 'hidden')), seller_reply text, helpful_count int not null default 0, created_at timestamptz not null default now()
);
create index product_reviews_product_idx on public.product_reviews(product_id);
create index product_reviews_user_idx on public.product_reviews(user_id);
create table public.product_questions (id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, question text not null, answer text, answered_at timestamptz, is_hidden boolean not null default false, created_at timestamptz not null default now());
create index product_questions_product_idx on public.product_questions(product_id);
create index product_questions_user_idx on public.product_questions(user_id);

---------------------------------------------------------------- triggers
create function public.log_stock_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text; v_pid uuid; v_vid uuid; was int := case when tg_op = 'INSERT' then 0 else old.stock_quantity end;
begin
  if was = new.stock_quantity then return null; end if;
  if tg_table_name = 'products' then
    if exists (select 1 from public.product_variants where product_id = new.id) then return null; end if;
    v_pid := new.id; v_name := new.name;
  else
    v_pid := new.product_id; v_vid := new.id; select p.name || ' (' || concat_ws(', ', new.colour, new.size) || ')' into v_name from public.products p where p.id = new.product_id;
  end if;
  insert into public.store_inventory_logs(product_id, variant_id, product_name, adjustment, previous_stock, new_stock, reason, changed_by, event_type, order_id)
  values (v_pid, v_vid, v_name, new.stock_quantity - was, was, new.stock_quantity, coalesce(nullif(current_setting('kc.reason', true), ''), case when tg_op = 'INSERT' then 'Opening stock' else 'Edited' end), auth.uid(), coalesce(nullif(current_setting('kc.event', true), ''), 'manual_adjustment'), nullif(current_setting('kc.order', true), '')::uuid);
  return null;
end $$;
-- A product with choices has the stock of its choices added up.
create function public.sync_variant_stock() returns trigger language plpgsql security definer set search_path = '' as $$
declare pid uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p set stock_quantity = (select coalesce(sum(v.stock_quantity), 0) from public.product_variants v where v.product_id = pid and v.is_active) where p.id = pid and exists (select 1 from public.product_variants v where v.product_id = pid);
  return null;
end $$;
create function public.refresh_ratings() returns trigger language plpgsql security definer set search_path = '' as $$
declare pid uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products set (rating_avg, rating_count) = (select round(avg(rating), 2), count(*) from public.product_reviews where product_id = pid and status = 'published') where id = pid;
  return null;
end $$;
create function public.order_item_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and current_setting('kc.reopen', true) is distinct from 'on' and not exists (select 1 from public.order_status_transitions where from_status = old.status and to_status = new.status) then
    raise exception 'An item that is % cannot become %.', replace(old.status, '_', ' '), replace(new.status, '_', ' '); end if;
  new.updated_at := now(); if new.status = 'delivered' and old.status <> 'return_requested' then new.delivered_at := now(); end if;
  return new;
end $$;
-- The order is as far along as its slowest active item.
create function public.order_item_rollup() returns trigger language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return null; end if;
  insert into public.order_events(order_id, item_id, status, note, actor_id) values (new.order_id, new.id, new.status, nullif(current_setting('kc.note', true), ''), auth.uid());
  select case when bool_and(status = 'cancelled') then 'cancelled' when bool_and(status in ('cancelled', 'returned', 'refund_processing', 'refunded', 'replaced')) then 'returned'
    else (array['new', 'confirmed', 'processing', 'packed', 'shipped', 'delivered'])[1 + min(case status when 'pending' then 0 when 'confirmed' then 1 when 'processing' then 2 when 'packed' then 3 when 'shipped' then 4
      when 'cancelled' then null when 'returned' then null when 'refund_processing' then null when 'refunded' then null when 'replaced' then null else 5 end)] end
  into s from public.store_order_items where order_id = new.order_id;
  update public.store_orders set status = s where id = new.order_id and status is distinct from s;
  return null;
end $$;
create trigger products_updated before update on public.products for each row execute function public.set_updated_at();
create trigger products_log_stock after insert or update of stock_quantity on public.products for each row execute function public.log_stock_change();
create trigger variants_log_stock after insert or update of stock_quantity on public.product_variants for each row execute function public.log_stock_change();
create trigger variants_sync after insert or update or delete on public.product_variants for each row execute function public.sync_variant_stock();
create trigger reviews_ratings after insert or update or delete on public.product_reviews for each row execute function public.refresh_ratings();
create trigger orders_updated before update on public.store_orders for each row execute function public.set_updated_at();
create trigger order_item_guard before update on public.store_order_items for each row execute function public.order_item_guard();
create trigger order_item_rollup after insert or update on public.store_order_items for each row execute function public.order_item_rollup();

---------------------------------------------------------------- stock
-- The only way orders and adjustments move stock. Returns null, and changes nothing, when there is not enough.
create function public.move_stock(p_product uuid, p_variant uuid, p_delta int, p_reason text, p_event text, p_order uuid default null) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform set_config('kc.reason', p_reason, true), set_config('kc.event', p_event, true), set_config('kc.order', coalesce(p_order::text, ''), true);
  if p_variant is not null then update public.product_variants set stock_quantity = stock_quantity + p_delta where id = p_variant and product_id = p_product and stock_quantity + p_delta >= 0 returning stock_quantity into n;
  else update public.products set stock_quantity = stock_quantity + p_delta where id = p_product and stock_quantity + p_delta >= 0 and not exists (select 1 from public.product_variants where product_id = p_product) returning stock_quantity into n; end if;
  perform set_config('kc.reason', '', true), set_config('kc.event', '', true), set_config('kc.order', '', true);
  return n;
end $$;
create function public.adjust_stock(p_product uuid, p_variant uuid, p_delta int, p_reason text) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.has_perm('catalogue') then raise exception 'Only shop staff can change stock.' using errcode = '42501'; end if;
  n := public.move_stock(p_product, p_variant, p_delta, p_reason, 'manual_adjustment');
  if n is null then raise exception 'Stock cannot go below zero.'; end if;
  return n;
end $$;

---------------------------------------------------------------- prices
create function public.check_pincode(p_pin text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.serviceable_pincodes%rowtype; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_pin !~ '^[1-9][0-9]{5}$' then return '{"valid":false}'; end if;
  if not exists (select 1 from public.serviceable_pincodes) then return '{"valid":true,"serviceable":true,"known":false,"cod":true,"express":false}'; end if;
  select * into r from public.serviceable_pincodes where p_pin like prefix || '%' order by length(prefix) desc limit 1;
  if r.prefix is null or not r.is_active then return '{"valid":true,"serviceable":false,"known":true}'; end if;
  return jsonb_build_object('valid', true, 'serviceable', true, 'known', true, 'cod', r.cod, 'express', r.express, 'min_date', today + r.min_days, 'max_date', today + r.max_days);
end $$;
-- The bag, the checkout and place_order all use this one calculation.
create function public.price_cart(p jsonb, p_user uuid default null, p_phone text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ship jsonb; cod jsonb; pin jsonb; c public.promo_codes%rowtype; l record; lines jsonb := '[]'; problems jsonb := '[]'; v_code text := nullif(upper(regexp_replace(coalesce(p->>'coupon', ''), '\s', '', 'g')), ''); coupon_error text; ph text := public.phone10(p_phone);
  subtotal bigint := 0; discount bigint := 0; shipping bigint := 0; cod_fee bigint := 0; n int := 0; cod_ok boolean; express_ok boolean;
begin
  select value into ship from public.store_settings where key = 'shipping'; select value into cod from public.store_settings where key = 'cod';
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') > 50 then raise exception 'Your bag could not be read.'; end if;
  cod_ok := coalesce((cod->>'enabled')::boolean, false);
  for l in
    select i.pid, i.vid, i.qty, x.id, x.name, x.gst_bps, x.hsn_code, x.return_days, x.cod_allowed, x.is_active and x.approval_status = 'approved' live, coalesce(v.price_paise, x.price_paise) unit, x.compare_at_price_paise mrp,
      case when v.id is null then x.stock_quantity else v.stock_quantity end stock, nullif(concat_ws(', ', v.colour, v.size), '') vtitle, v.id found, exists (select 1 from public.product_variants o where o.product_id = x.id) choices,
      (select image_url from public.product_images m where m.product_id = x.id order by is_primary desc, sort_order limit 1) image
    from (select (e->>'product_id')::uuid pid, nullif(e->>'variant_id', '')::uuid vid, sum(greatest(1, least(coalesce((e->>'quantity')::int, 1), 100)))::int qty from jsonb_array_elements(p->'items') e group by 1, 2) i
    left join public.products x on x.id = i.pid left join public.product_variants v on v.id = i.vid and v.product_id = i.pid and v.is_active order by x.name, vtitle
  loop
    if l.id is null or not l.live or (l.vid is not null and l.found is null) or (l.vid is null and l.choices) then
      problems := problems || jsonb_build_object('product_id', l.pid, 'variant_id', l.vid, 'code', 'unavailable', 'message', case when l.live and l.choices and l.vid is null then l.name || ' needs a colour or size.' when l.live then l.name || ' is no longer available.' else 'One of the pieces is no longer available.' end); continue; end if;
    if l.stock < l.qty then problems := problems || jsonb_build_object('product_id', l.pid, 'variant_id', l.vid, 'code', 'stock', 'message', case when l.stock = 0 then l.name || ' is sold out.' else 'Only ' || l.stock || ' left of ' || l.name || '.' end); end if;
    if l.qty > 10 then problems := problems || jsonb_build_object('product_id', l.pid, 'variant_id', l.vid, 'code', 'limit', 'message', 'You can order up to 10 of ' || l.name || '.'); end if;
    subtotal := subtotal + l.unit::bigint * l.qty; n := n + l.qty; cod_ok := cod_ok and l.cod_allowed;
    lines := lines || jsonb_build_object('product_id', l.pid, 'variant_id', l.vid, 'name', l.name, 'variant_title', l.vtitle, 'image', l.image, 'quantity', l.qty, 'unit_price_paise', l.unit, 'mrp_paise', greatest(coalesce(l.mrp, 0), l.unit), 'gst_bps', l.gst_bps, 'hsn_code', l.hsn_code, 'return_days', l.return_days, 'discount_paise', 0);
  end loop;

  if v_code is not null then
    select * into c from public.promo_codes x where x.code = v_code;
    if c.id is null or not c.is_active then coupon_error := 'This code is not available.';
    elsif c.starts_at > now() then coupon_error := 'This code is not active yet.';
    elsif c.ends_at < now() then coupon_error := 'This code has expired.';
    elsif c.usage_count >= c.usage_limit then coupon_error := 'This code has been fully used.';
    elsif (c.first_order_only or c.per_customer_limit is not null) and p_user is null and ph = '' then coupon_error := 'Enter your mobile number to use this code.';
    elsif c.first_order_only and exists (select 1 from public.store_orders o where o.status <> 'cancelled' and o.payment_status in ('paid', 'cod_due', 'partially_refunded', 'refunded') and (o.user_id = p_user or o.phone = ph)) then coupon_error := 'This code is for first orders only.';
    elsif (select count(*) from public.store_orders o where o.coupon_code = c.code and o.status <> 'cancelled' and (o.user_id = p_user or o.phone = ph)) >= c.per_customer_limit then coupon_error := 'You have already used this code.';
    elsif subtotal < c.min_order_paise then coupon_error := 'Add ₹' || ceil((c.min_order_paise - subtotal) / 100.0) || ' more to use this code.';
    elsif subtotal > 0 then
      discount := least(case c.discount_type when 'percent' then subtotal * c.discount_value / 100 else c.discount_value end, c.max_discount_paise, subtotal);
      -- Shared over the lines by value, so a refund of one line gives back exactly what was paid for it. Rounding adds up to the whole.
      with x as (select ord, e, sum((e->>'unit_price_paise')::bigint * (e->>'quantity')::int) over (order by ord) upto from jsonb_array_elements(lines) with ordinality t(e, ord)),
      y as (select ord, e, div(discount * upto, subtotal)::bigint upto from x)
      select jsonb_agg(e || jsonb_build_object('discount_paise', upto - coalesce(prev, 0)) order by ord) into lines from (select ord, e, upto, lag(upto) over (order by ord) prev from y) z;
    end if;
  end if;

  pin := public.check_pincode(coalesce(p->>'pincode', ''));
  if nullif(p->>'pincode', '') is not null then
    if not (pin->>'valid')::boolean then problems := problems || '{"code":"pincode","message":"Enter a valid 6-digit PIN code."}'::jsonb;
    elsif not (pin->>'serviceable')::boolean then problems := problems || '{"code":"pincode","message":"We do not deliver to this PIN code yet."}'::jsonb; end if;
    cod_ok := cod_ok and coalesce((pin->>'cod')::boolean, false);
  end if;
  express_ok := ship->>'express_paise' is not null and coalesce((pin->>'express')::boolean, false);
  if n > 0 then
    if p->>'delivery' = 'express' and express_ok then shipping := (ship->>'express_paise')::int;
    elsif ship->>'free_above_paise' is null or subtotal - discount < (ship->>'free_above_paise')::int then shipping := coalesce((ship->>'standard_paise')::int, 0); end if;
  end if;
  cod_ok := cod_ok and subtotal - discount <= coalesce((cod->>'max_order_paise')::int, 0);
  if p->>'payment_method' = 'cod' and cod_ok and n > 0 then cod_fee := coalesce((cod->>'fee_paise')::int, 0); end if;
  return jsonb_build_object('lines', lines, 'problems', problems, 'count', n, 'subtotal_paise', subtotal, 'discount_paise', discount, 'coupon', case when coupon_error is null then c.code end, 'coupon_error', coupon_error, 'shipping_paise', shipping, 'cod_fee_paise', cod_fee,
    'total_paise', subtotal - discount + shipping + cod_fee, 'cod_available', cod_ok, 'express_available', express_ok, 'free_above_paise', ship->'free_above_paise', 'express_paise', ship->'express_paise', 'standard_paise', ship->'standard_paise', 'cod_fee_setting_paise', cod->'fee_paise', 'delivery', pin);
end $$;

---------------------------------------------------------------- placing and paying (server only)
create function public.order_confirmed(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.store_order_items set status = 'confirmed' where order_id = p_order and status = 'pending';
  update public.store_orders set hold_expires_at = null where id = p_order;
  update public.products p set sold_count = sold_count + i.q from (select product_id, sum(quantity) q from public.store_order_items where order_id = p_order and product_id is not null group by 1) i where p.id = i.product_id;
end $$;
create function public.place_order(p jsonb, p_user uuid default null, p_verified_phone text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb; l jsonb; o public.store_orders%rowtype; c public.promo_codes%rowtype; a jsonb := p->'address'; method text := p->>'payment_method'; is_cod boolean := p->>'payment_method' = 'cod'; is_new boolean := false;
begin
  if length(coalesce(p->>'idempotency_key', '')) < 16 then raise exception 'Missing order key.'; end if;
  -- Two taps on the button send the same key: the second waits here, then gets the first order back.
  perform pg_advisory_xact_lock(hashtextextended(p->>'idempotency_key', 0));
  select * into o from public.store_orders where idempotency_key = p->>'idempotency_key';
  if o.id is null then
    is_new := true;
    if method is null or method not in ('razorpay', 'cod') then raise exception 'Choose a payment method.'; end if;
    if length(trim(coalesce(a->>'name', ''))) < 2 or public.phone10(a->>'phone') !~ '^[6-9][0-9]{9}$' or length(trim(coalesce(a->>'line1', ''))) < 5 or length(trim(coalesce(a->>'city', ''))) < 2 or length(trim(coalesce(a->>'state', ''))) < 2 then raise exception 'Check the delivery name, mobile number and address.'; end if;
    if coalesce(a->>'pincode', '') = '' then raise exception 'Enter a valid 6-digit PIN code.'; end if;
    -- Locked in id order so that orders placed together cannot block each other, then priced with the locked rows.
    perform 1 from public.products where id in (select (e->>'product_id')::uuid from jsonb_array_elements(p->'items') e) order by id for update;
    q := public.price_cart(p || jsonb_build_object('pincode', a->>'pincode'), p_user, coalesce(p_verified_phone, a->>'phone'));
    if jsonb_array_length(q->'problems') > 0 then raise exception '%', q->'problems'->0->>'message'; end if;
    if (q->>'count')::int = 0 then raise exception 'Your bag is empty.'; end if;
    if q->>'coupon_error' is not null then raise exception '%', q->>'coupon_error'; end if;
    if (p->>'expected_total_paise')::bigint is distinct from (q->>'total_paise')::bigint then raise exception 'The total has changed. Check it and try again.' using errcode = 'KC001'; end if;
    if is_cod and not (q->>'cod_available')::boolean then raise exception 'Cash on delivery is not available for this order.'; end if;
    if not is_cod and (q->>'total_paise')::int < 100 then raise exception 'The order total must be at least ₹1.'; end if;
    insert into public.store_orders(user_id, customer_name, phone, email, address, shipping_address, customer_note, subtotal_paise, discount_paise, coupon_code, shipping_paise, cod_fee_paise, total_paise, payment_method, delivery_option, estimate_min, estimate_max, payment_status, stock_held, hold_expires_at, idempotency_key)
    values (p_user, trim(a->>'name'), public.phone10(a->>'phone'), nullif(trim(a->>'email'), ''), concat_ws(E'\n', trim(a->>'line1'), nullif(trim(a->>'line2'), ''), trim(a->>'city') || ', ' || trim(a->>'state') || ' ' || (a->>'pincode')), a, nullif(left(trim(p->>'note'), 1000), ''),
      (q->>'subtotal_paise')::int, (q->>'discount_paise')::int, q->>'coupon', (q->>'shipping_paise')::int, (q->>'cod_fee_paise')::int, (q->>'total_paise')::int, method, case when p->>'delivery' = 'express' and (q->>'express_available')::boolean then 'express' else 'standard' end,
      (q->'delivery'->>'min_date')::date, (q->'delivery'->>'max_date')::date, case when is_cod then 'cod_due' else 'pending' end, true,
      case when not is_cod then now() + make_interval(mins => coalesce((select (value->>'hold_minutes')::int from public.store_settings where key = 'checkout'), 30)) end, p->>'idempotency_key') returning * into o;
    if o.coupon_code is not null then
      update public.promo_codes set usage_count = usage_count + 1 where code = o.coupon_code and (usage_limit is null or usage_count < usage_limit) returning * into c;
      if c.id is null then raise exception 'This code has been fully used.'; end if;
      insert into public.promo_redemptions values (o.id, c.id);
    end if;
    for l in select value from jsonb_array_elements(q->'lines') loop
      if public.move_stock((l->>'product_id')::uuid, (l->>'variant_id')::uuid, -(l->>'quantity')::int, 'Order ' || o.order_number, 'sale', o.id) is null then raise exception '% just sold out.', l->>'name'; end if;
      insert into public.store_order_items(order_id, product_id, variant_id, name, variant_title, image_url, unit_price_paise, mrp_paise, quantity, discount_paise, net_paise, gst_bps, hsn_code, return_days)
      values (o.id, (l->>'product_id')::uuid, (l->>'variant_id')::uuid, l->>'name', l->>'variant_title', l->>'image', (l->>'unit_price_paise')::int, (l->>'mrp_paise')::int, (l->>'quantity')::int, (l->>'discount_paise')::int, (l->>'unit_price_paise')::int * (l->>'quantity')::int - (l->>'discount_paise')::int, (l->>'gst_bps')::int, l->>'hsn_code', (l->>'return_days')::int);
    end loop;
    if is_cod then perform public.order_confirmed(o.id); end if;
  end if;
  return jsonb_build_object('id', o.id, 'order_number', o.order_number, 'total_paise', o.total_paise, 'access_token', o.access_token, 'payment_method', o.payment_method, 'razorpay_order_id', o.razorpay_order_id, 'payment_status', o.payment_status, 'existing', not is_new);
end $$;
create function public.release_coupon(p_order uuid) returns void language sql security definer set search_path = '' as $$
  with gone as (delete from public.promo_redemptions where order_id = p_order returning promo_id) update public.promo_codes set usage_count = greatest(0, usage_count - 1) where id in (select promo_id from gone) $$;
create function public.release_unpaid_order(p_order uuid, p_note text default 'Payment was not completed') returns boolean language plpgsql security definer set search_path = '' as $$
declare o public.store_orders%rowtype; it record;
begin
  select * into o from public.store_orders where id = p_order for update;
  if o.id is null or o.payment_status not in ('pending', 'failed') or not o.stock_held then return false; end if;
  for it in select * from public.store_order_items where order_id = o.id and status = 'pending' order by product_id loop
    if it.product_id is not null then perform public.move_stock(it.product_id, it.variant_id, it.quantity, 'Order ' || o.order_number || ' was not paid', 'release', o.id); end if;
  end loop;
  perform public.release_coupon(o.id), set_config('kc.note', p_note, true);
  update public.store_orders set stock_held = false, hold_expires_at = null, payment_status = 'cancelled' where id = o.id;
  update public.store_order_items set status = 'cancelled' where order_id = o.id and status = 'pending';
  perform set_config('kc.note', '', true);
  return true;
end $$;
create function public.expire_unpaid_orders() returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id from public.store_orders where stock_held and payment_status in ('pending', 'failed') and hold_expires_at < now() order by hold_expires_at limit 100 for update skip locked loop
    if public.release_unpaid_order(r.id, 'The time to pay was over') then n := n + 1; end if; end loop;
  return n;
end $$;
create function public.confirm_paid_order_and_decrement_stock(p_order_id uuid, p_payment_id text, p_signature text default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare o public.store_orders%rowtype; it record; short boolean := false;
begin
  select * into o from public.store_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.payment_status in ('paid', 'partially_refunded', 'refunded') then
    -- A second, different payment for the same order is money that has to go back.
    if o.razorpay_payment_id is distinct from p_payment_id then
      insert into public.payment_transactions(order_id, provider, kind, provider_ref, amount_paise, detail) values (o.id, 'razorpay', 'captured', p_payment_id, o.total_paise, 'Paid twice') on conflict do nothing;
      if found then insert into public.refunds(order_id, amount_paise, reason) values (o.id, o.total_paise, 'Paid twice'); end if;
    end if;
    return true;
  end if;
  insert into public.payment_transactions(order_id, provider, kind, provider_ref, amount_paise) values (o.id, 'razorpay', 'captured', p_payment_id, o.total_paise) on conflict do nothing;
  if not o.stock_held then
    -- The hold ended before the money arrived: take the stock again if it is still there, otherwise all of it goes back.
    begin
      for it in select * from public.store_order_items where order_id = o.id order by product_id loop
        if it.product_id is null or public.move_stock(it.product_id, it.variant_id, -it.quantity, 'Order ' || o.order_number, 'sale', o.id) is null then raise exception 'short'; end if;
      end loop;
    exception when raise_exception then short := true; end;
  end if;
  update public.store_orders set payment_status = 'paid', razorpay_payment_id = p_payment_id, razorpay_signature = coalesce(p_signature, razorpay_signature), hold_expires_at = null, stock_held = not short where id = o.id;
  if short then insert into public.refunds(order_id, amount_paise, reason) values (o.id, o.total_paise, 'Paid after the pieces sold out'); return true; end if;
  if o.status = 'cancelled' then
    perform set_config('kc.reopen', 'on', true); update public.store_order_items set status = 'pending' where order_id = o.id; perform set_config('kc.reopen', '', true);
  end if;
  perform public.order_confirmed(o.id);
  return true;
end $$;

---------------------------------------------------------------- packing, sending, cancelling
create function public.require_perm(p text) returns void language plpgsql stable security definer set search_path = '' as $$ begin if not public.has_perm(p) then raise exception 'You cannot do this.' using errcode = '42501'; end if; end $$;
create function public.advance_order_item(p_item uuid, p_status text, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_perm('orders');
  if p_status not in ('processing', 'packed') then raise exception 'Use the parcel to record sending and delivery.'; end if;
  update public.store_order_items set status = p_status where id = p_item;
end $$;
create function public.create_shipment(p_items uuid[], p_courier text, p_tracking text, p_url text default null) returns uuid language plpgsql security definer set search_path = '' as $$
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
  return ship;
end $$;
create function public.update_shipment(p_id uuid, p_status text, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare s public.shipments%rowtype; o public.store_orders%rowtype;
begin
  perform public.require_perm('orders');
  select * into s from public.shipments where id = p_id for update;
  if s.id is null or s.status <> 'shipped' or p_status <> 'delivered' then raise exception 'This parcel cannot be changed.'; end if;
  if length(trim(coalesce(p_note, ''))) < 2 then raise exception 'Record who received the parcel.'; end if;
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
create function public.item_refund(p_item uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare it public.store_order_items%rowtype; o public.store_orders%rowtype; extra int := 0; paid int; prior int;
begin
  select * into it from public.store_order_items where id = p_item; select * into o from public.store_orders where id = it.order_id for update;
  if o.payment_status not in ('paid', 'partially_refunded') then return; end if;
  -- The delivery charge goes back only when nothing in the order was sent.
  if not exists (select 1 from public.store_order_items where order_id = o.id and status <> 'cancelled') then extra := o.shipping_paise + o.cod_fee_paise; end if;
  paid := o.total_paise; select coalesce(sum(amount_paise), 0) into prior from public.refunds where order_id = o.id and reason <> 'Paid twice';
  if least(it.net_paise + extra, paid - prior) > 0 then insert into public.refunds(order_id, item_id, amount_paise, reason) values (o.id, it.id, least(it.net_paise + extra, paid - prior), p_reason) on conflict do nothing; end if;
end $$;
create function public.cancel_order_item(p_item uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare it public.store_order_items%rowtype; o public.store_orders%rowtype;
begin
  perform public.require_perm('orders');
  select * into o from public.store_orders where id = (select order_id from public.store_order_items where id = p_item) for update;
  select * into it from public.store_order_items where id = p_item for update;
  if it.id is null then raise exception 'That piece is not in an order.'; end if;
  if it.status not in ('pending', 'confirmed', 'processing', 'packed') then raise exception 'This piece is already % and cannot be cancelled.', replace(it.status, '_', ' '); end if;
  -- An order nobody has paid for is let go as a whole.
  if o.payment_status in ('pending', 'failed') then perform public.release_unpaid_order(o.id, coalesce(nullif(trim(p_reason), ''), 'Cancelled')); return; end if;
  perform set_config('kc.note', left(trim(coalesce(p_reason, '')), 300), true);
  update public.store_order_items set status = 'cancelled' where id = p_item;
  perform set_config('kc.note', '', true);
  if it.product_id is not null and o.stock_held then perform public.move_stock(it.product_id, it.variant_id, it.quantity, 'Cancelled from order ' || o.order_number, 'cancellation', o.id); end if;
  perform public.item_refund(p_item, 'Cancelled');
  if o.payment_status = 'cod_due' then
    if exists (select 1 from public.store_order_items where order_id = o.id and status <> 'cancelled') then update public.store_orders set total_paise = total_paise - it.net_paise where id = o.id;
    else perform public.release_coupon(o.id); update public.store_orders set payment_status = 'cancelled', stock_held = false, total_paise = 0 where id = o.id; end if;
  end if;
end $$;
create function public.claim_refund(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.refunds%rowtype;
begin
  update public.refunds set status = 'processing', error = null where id = p_id and status in ('pending', 'failed') returning * into r;
  if r.id is null then return null; end if;
  -- For an order paid twice, it is the second payment that goes back.
  return (select jsonb_build_object('amount', r.amount_paise, 'method', o.payment_method, 'payment_id', case when r.reason = 'Paid twice' then (select t.provider_ref from public.payment_transactions t where t.order_id = o.id and t.detail = 'Paid twice' and t.kind = 'captured' order by t.created_at offset (select count(*) from public.refunds x where x.order_id = o.id and x.reason = 'Paid twice' and x.created_at < r.created_at) limit 1) else o.razorpay_payment_id end) from public.store_orders o where o.id = r.order_id);
end $$;
create function public.settle_refund(p_id uuid, p_ok boolean, p_ref text, p_error text default null) returns void language plpgsql security definer set search_path = '' as $$
declare r public.refunds%rowtype; back int;
begin
  select * into r from public.refunds where id = p_id for update;
  if r.id is null or r.status = 'processed' then return; end if;
  update public.refunds set status = case when p_ok then 'processed' else 'failed' end, provider_ref = coalesce(p_ref, provider_ref), error = left(p_error, 300), processed_at = case when p_ok then now() end where id = p_id;
  if not p_ok then return; end if;
  insert into public.payment_transactions(order_id, provider, kind, provider_ref, amount_paise, detail) values (r.order_id, case when p_ref like 'rfnd_%' then 'razorpay' else 'manual' end, 'refund', p_ref, r.amount_paise, r.reason) on conflict do nothing;
  if r.reason = 'Paid twice' then return; end if;
  update public.store_order_items set status = 'refunded' where id = r.item_id and status = 'refund_processing';
  select coalesce(sum(amount_paise), 0) into back from public.refunds where order_id = r.order_id and status = 'processed' and reason <> 'Paid twice';
  update public.store_orders set payment_status = case when back >= total_paise then 'refunded' else 'partially_refunded' end where id = r.order_id;
end $$;
create function public.hit_rate_limit(p_key text, p_max int, p_seconds int) returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.rate_limits as r values (p_key, 1, now() + make_interval(secs => p_seconds)) on conflict (key) do update set count = case when r.resets_at < now() then 1 else r.count + 1 end, resets_at = case when r.resets_at < now() then excluded.resets_at else r.resets_at end returning count into n;
  if random() < 0.01 then delete from public.rate_limits where resets_at < now() - interval '1 day'; end if;
  return n <= p_max;
end $$;

---------------------------------------------------------------- what visitors see
create function public.shop_catalogue() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'name', p.name, 'summary', p.short_description, 'description', p.description,
    'price', p.price_paise, 'mrp', greatest(coalesce(p.compare_at_price_paise, 0), p.price_paise), 'stock', p.stock_quantity, 'low', p.low_stock_threshold,
    'category', c.slug, 'category_name', c.name, 'category_order', coalesce(g.sort_order, c.sort_order) * 1000 + case when g.id is null then 0 else c.sort_order end,
    'colour', p.colour, 'material', p.material, 'size', p.size, 'dimensions', p.dimensions, 'weight', p.weight_grams, 'care', p.care_instructions, 'warranty', p.warranty, 'specs', p.specs,
    'audience', p.audience, 'occasions', p.occasions, 'tags', p.tags, 'video', p.video_url, 'size_label', p.size_label,
    'rating', p.rating_avg, 'ratings', p.rating_count, 'popularity', p.sold_count * 20 + p.view_count, 'sold', p.sold_count, 'created', p.created_at, 'sample', p.is_sample,
    'images', i.list,
    'variants', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'colour', v.colour, 'size', v.size, 'price', coalesce(v.price_paise, p.price_paise), 'stock', v.stock_quantity) order by v.sort_order, v.id)
      from public.product_variants v where v.product_id = p.id and v.is_active), '[]')
  ) order by p.position, p.created_at desc, p.id), '[]')
  from public.products p
  left join public.product_categories c on c.id = p.category_id
  left join public.product_categories g on g.id = c.parent_id
  cross join lateral (select jsonb_agg(jsonb_build_object('src', x.image_url, 'alt', coalesce(x.alt_text, p.name)) order by x.is_primary desc, x.sort_order, x.id) list from public.product_images x where x.product_id = p.id) i
  where p.approval_status = 'approved' and (p.is_active or p.is_sample) and i.list is not null
$$;

---------------------------------------------------------------- saving a product
-- Runs with the caller's own rights, so the row rules on each table decide who may save. Everything is saved, or nothing is.
create function public.save_product(p_id uuid, p jsonb) returns text language plpgsql security invoker set search_path = '' as $$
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

create function public.track_view(p_id uuid) returns void language sql security definer set search_path = '' as $$ update public.products set view_count = view_count + 1 where id = p_id $$;

---------------------------------------------------------------- who may read and change what
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); execute format('grant all on public.%I to service_role', t); end loop;
  foreach t in array array['product_categories', 'products', 'product_images', 'product_variants', 'promo_codes', 'serviceable_pincodes', 'product_reviews', 'product_questions'] loop
    execute format('create policy "admins manage" on public.%I for all to authenticated using ((select public.has_perm(''catalogue''))) with check ((select public.has_perm(''catalogue'')))', t); execute format('grant select, insert, update, delete on public.%I to authenticated', t); end loop;
  foreach t in array array['store_orders', 'store_order_items', 'order_events', 'payment_transactions', 'refunds', 'shipments', 'shipment_items', 'store_inventory_logs'] loop
    execute format('create policy "admins read" on public.%I for select to authenticated using ((select public.has_perm(''orders'')))', t); execute format('grant select on public.%I to authenticated', t); end loop;
  foreach t in array array['product_categories', 'store_settings', 'serviceable_pincodes'] loop execute format('create policy "everyone reads" on public.%I for select to anon, authenticated using (true)', t); execute format('grant select on public.%I to anon, authenticated', t); end loop;
end $$;
create policy "admins change" on public.store_settings for update to authenticated using ((select public.has_perm('finance'))) with check ((select public.has_perm('finance')));
grant update on public.store_settings to authenticated;
create policy "own row" on public.store_admins for select to authenticated using (user_id = (select auth.uid()));
grant select on public.store_admins to authenticated;
create policy "published" on public.product_reviews for select to anon, authenticated using (status = 'published');
create policy "answered" on public.product_questions for select to anon, authenticated using (answer is not null and not is_hidden);
grant select (id, product_id, author, rating, title, body, photos, status, seller_reply, helpful_count, created_at) on public.product_reviews to anon;
grant select (id, product_id, question, answer, answered_at, is_hidden, created_at) on public.product_questions to anon;
grant usage on all sequences in schema public to service_role;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.shop_catalogue(), public.check_pincode(text), public.track_view(uuid) to anon, authenticated;
grant execute on function public.has_perm(text), public.make_slug(text), public.adjust_stock(uuid, uuid, int, text), public.save_product(uuid, jsonb), public.advance_order_item(uuid, text, text), public.create_shipment(uuid[], text, text, text), public.update_shipment(uuid, text, text), public.cancel_order_item(uuid, text) to authenticated;

---------------------------------------------------------------- photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('shop-pieces', 'shop-pieces', true, 5242880, array['image/webp', 'image/jpeg', 'image/png']);
create policy "Admins manage shop photos" on storage.objects for all to authenticated using (bucket_id = 'shop-pieces' and (select public.has_perm('catalogue'))) with check (bucket_id = 'shop-pieces' and (select public.has_perm('catalogue')));
