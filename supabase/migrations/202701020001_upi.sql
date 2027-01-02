-- Pay by UPI without a payment company: the customer pays the shop's own UPI ID and enters the 12-digit number from their UPI app.
-- The site cannot see the bank, so an order counts as paid only after staff have found the money and said so.

create function pg_temp.patch(fn regprocedure, old text, new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(fn);
begin
  if (length(d) - length(replace(d, old, ''))) / length(old) <> 1 then raise exception 'Cannot change %: "%" is not there once.', fn, old; end if;
  execute replace(d, old, new);
end $$;

-- The UPI ID is shown to every customer who pays, so it is not a secret.
insert into public.store_settings(key, value) values ('upi', '{"enabled":false,"id":"","name":""}') on conflict (key) do nothing;
alter table public.store_orders drop constraint store_orders_payment_method_check, add constraint store_orders_payment_method_check check (payment_method in ('razorpay', 'cod', 'upi')),
  add column upi_ref text check (upi_ref ~ '^[0-9]{12}$'), add column upi_ref_at timestamptz, add column upi_refused boolean not null default false;
-- One payment can pay for one order only.
create unique index store_orders_upi_ref_idx on public.store_orders(upi_ref);

---------------------------------------------------------------- the steps every order already takes
select pg_temp.patch('public.place_order(jsonb, uuid, text)', 'method not in (''razorpay'', ''cod'') then raise exception ''Choose a payment method.''; end if;', 'method not in (''razorpay'', ''cod'', ''upi'') then raise exception ''Choose a payment method.''; end if;
    if method = ''upi'' and not exists (select 1 from public.store_settings where key = ''upi'' and (value->>''enabled'')::boolean and value->>''id'' <> '''') then raise exception ''Paying by UPI code is not available right now.''; end if;');
-- Scanning, paying and copying the number takes longer, so the pieces are held for half an hour more.
select pg_temp.patch('public.place_order(jsonb, uuid, text)', 'where key = ''checkout''), 30))', 'where key = ''checkout''), 30) + case when method = ''upi'' then 30 else 0 end)');
select pg_temp.patch('public.confirm_paid_order_and_decrement_stock(uuid, text, text)', 'values (o.id, ''razorpay'', ''captured'', p_payment_id, o.total_paise) on conflict', 'values (o.id, o.payment_method, ''captured'', p_payment_id, o.total_paise) on conflict');
select pg_temp.patch('public.confirm_paid_order_and_decrement_stock(uuid, text, text)', 'razorpay_payment_id = p_payment_id, razorpay_signature', 'razorpay_payment_id = case when o.payment_method = ''razorpay'' then p_payment_id end, razorpay_signature');
select pg_temp.patch('public.shop_report(integer)', 'payment_method = ''razorpay'' and payment_status', 'payment_method in (''razorpay'', ''upi'') and payment_status');
select pg_temp.patch('public.shop_report(integer)', '''returns'', (select count(*) from public.return_requests', '''upi'', (select count(*) from public.store_orders where upi_ref is not null and payment_status in (''pending'', ''failed'', ''cancelled'')), ''returns'', (select count(*) from public.return_requests');
select pg_temp.patch('public.my_orders()', '''method'', o.payment_method,', '''method'', o.payment_method, ''checking'', o.upi_ref is not null and o.payment_status in (''pending'', ''failed'', ''cancelled''),');

---------------------------------------------------------------- the customer says they have paid (server only)
-- From then on the order waits for staff and does not run out. It also works after the time to pay was over, because the money may have been sent.
create function public.give_upi_ref(p_order uuid, p_ref text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.store_orders%rowtype; ref text := regexp_replace(coalesce(p_ref, ''), '\s', '', 'g');
begin
  select * into o from public.store_orders where id = p_order for update;
  if o.id is null or o.payment_method <> 'upi' or o.payment_status not in ('pending', 'failed', 'cancelled') then raise exception 'This order is already settled.'; end if;
  if ref !~ '^[0-9]{12}$' then raise exception 'Enter the 12-digit number your UPI app shows for this payment.'; end if;
  if exists (select 1 from public.store_orders where upi_ref = ref and id <> o.id) or exists (select 1 from public.payment_transactions where provider = 'upi' and kind = 'captured' and provider_ref = ref) then raise exception 'This number was already used for another order. Check it in your UPI app.'; end if;
  update public.store_orders set upi_ref = ref, upi_ref_at = now(), upi_refused = false, hold_expires_at = null where id = o.id;
  perform public.tell_shop(o.id, 'shop_upi', o.id || ':' || ref);
end $$;

---------------------------------------------------------------- staff look in the bank
-- p_ref is for a customer who paid but never entered the number. Answers whether the pieces are still there: if not, a refund is waiting.
create function public.confirm_upi(p_order uuid, p_ref text default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare o public.store_orders%rowtype;
begin
  perform public.require_perm('refunds');
  if p_ref is not null then perform public.give_upi_ref(p_order, p_ref); end if;
  select * into o from public.store_orders where id = p_order for update;
  if o.id is null or o.upi_ref is null or o.payment_status not in ('pending', 'failed', 'cancelled') then raise exception 'This payment is already settled.'; end if;
  perform set_config('kc.note', 'UPI payment ' || o.upi_ref || ' found', true);
  perform public.confirm_paid_order_and_decrement_stock(o.id, o.upi_ref);
  perform set_config('kc.note', '', true);
  return (select stock_held from public.store_orders where id = o.id);
end $$;
create function public.refuse_upi(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o public.store_orders%rowtype;
begin
  perform public.require_perm('refunds');
  select * into o from public.store_orders where id = p_order for update;
  if o.id is null or o.upi_ref is null or o.payment_status not in ('pending', 'failed', 'cancelled') then raise exception 'This payment is already settled.'; end if;
  insert into public.payment_transactions(order_id, provider, kind, provider_ref, amount_paise, detail) values (o.id, 'upi', 'failed', o.upi_ref, o.total_paise, 'Staff could not find this payment') on conflict do nothing;
  perform public.release_unpaid_order(o.id, 'The UPI payment was not found');
  update public.store_orders set upi_ref = null, upi_ref_at = null, upi_refused = true where id = o.id;
  perform public.tell_customer(o.id, 'upi_missing', o.id || ':' || o.upi_ref);
end $$;

revoke all on function public.give_upi_ref(uuid, text), public.confirm_upi(uuid, text), public.refuse_upi(uuid) from public, anon, authenticated;
grant execute on function public.give_upi_ref(uuid, text), public.confirm_upi(uuid, text), public.refuse_upi(uuid) to service_role;
grant execute on function public.confirm_upi(uuid, text), public.refuse_upi(uuid) to authenticated;
