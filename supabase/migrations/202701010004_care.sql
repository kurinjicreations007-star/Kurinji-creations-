-- Looking after the shop: a list of what went wrong, a health report and a backup the owner can download.

---------------------------------------------------------------- what went wrong
-- The same problem is one row with a count. It says where and what, never who.
create table public.site_problems (
  id uuid primary key default gen_random_uuid(), side text not null check (side in ('server', 'browser')), place text not null check (length(place) <= 120), message text not null check (length(message) <= 300),
  times int not null default 1, first_at timestamptz not null default now(), last_at timestamptz not null default now(), sorted_at timestamptz, unique (side, place, message)
);
-- When the daily clean-up last ran and when the last backup was downloaded.
create table public.site_marks (key text primary key, at timestamptz not null default now());

-- The shop gets at most one email a day about problems on the server. Problems in a browser are only listed, because an old phone or an add-on can cause them.
create function public.note_problem(p_side text, p_place text, p_message text) returns void language plpgsql security definer set search_path = '' as $$
declare v_place text := left(coalesce(nullif(trim(p_place), ''), '/'), 120); v_message text := left(coalesce(nullif(trim(p_message), ''), 'Unknown'), 300);
begin
  update public.site_problems set times = times + 1, last_at = now(), sorted_at = null where side = p_side and place = v_place and message = v_message;
  if not found then
    if p_side = 'browser' and (select count(*) from public.site_problems where side = 'browser') >= 300 then return; end if;
    insert into public.site_problems(side, place, message) values (p_side, v_place, v_message) on conflict (side, place, message) do update set times = public.site_problems.times + 1, last_at = now(), sorted_at = null;
  end if;
  if p_side = 'server' then perform public.tell_shop(null, 'shop_problem', (now() at time zone 'Asia/Kolkata')::date::text); end if;
end $$;
create function public.sort_problem(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_perm('team');
  update public.site_problems set sorted_at = now() where id = p_id;
end $$;
create function public.shop_health() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_perm('team');
  return jsonb_build_object(
    'problems', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'side', p.side, 'place', p.place, 'message', p.message, 'times', p.times, 'last_at', p.last_at) order by p.side = 'browser', p.last_at desc), '[]') from (select * from public.site_problems where sorted_at is null order by side = 'browser', last_at desc limit 30) p),
    'failed_messages', (select count(*) from public.outgoing_messages where status = 'failed' and created_at > now() - interval '7 days'),
    'daily_at', (select at from public.site_marks where key = 'daily'), 'backup_at', (select at from public.site_marks where key = 'backup'),
    'orders', (select count(*) from public.store_orders));
end $$;
create or replace function public.tidy_up() returns void language sql security definer set search_path = '' as $$
  delete from public.outgoing_messages where created_at < now() - interval '90 days';
  delete from public.stock_alerts where created_at < now() - interval '1 year';
  delete from public.rate_limits where resets_at < now() - interval '1 day';
  delete from public.site_problems where last_at < now() - interval '90 days';
  insert into public.site_marks values ('daily', now()) on conflict (key) do update set at = now() $$;

---------------------------------------------------------------- backup
-- Every table of the shop, found by itself so that a new one is never forgotten, and who the accounts belong to. Passwords are not in it.
-- scripts/restore-backup.mjs turns the file back into a shop.
create function public.shop_backup() returns jsonb language plpgsql security definer set search_path = '' as $$
declare t text; part jsonb; tables jsonb := '{}';
begin
  perform public.require_perm('team');
  for t in select c.relname from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname not in ('rate_limits', 'site_problems', 'site_marks') order by c.relname loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into part;
    tables := tables || jsonb_build_object(t, part);
  end loop;
  insert into public.site_marks values ('backup', now()) on conflict (key) do update set at = now();
  return jsonb_build_object('shop', 'Kurinji Creations', 'version', 1, 'made_at', now(), 'tables', tables,
    'sequences', (select coalesce(jsonb_object_agg(s.sequencename, s.last_value), '{}') from pg_catalog.pg_sequences s where s.schemaname = 'public' and s.last_value is not null),
    'accounts', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'phone', u.phone, 'created_at', u.created_at, 'confirmed_at', u.email_confirmed_at, 'phone_confirmed_at', u.phone_confirmed_at)), '[]') from auth.users u));
end $$;

---------------------------------------------------------------- who may read and change what
do $$ declare t text; f text; begin
  foreach t in array array['site_problems', 'site_marks'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); execute format('grant all on public.%I to service_role', t); end loop;
  foreach f in array array['note_problem(text,text,text)', 'sort_problem(uuid)', 'shop_health()', 'shop_backup()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f); end loop;
  foreach f in array array['sort_problem(uuid)', 'shop_health()', 'shop_backup()'] loop execute format('grant execute on function public.%s to authenticated', f); end loop;
end $$;
