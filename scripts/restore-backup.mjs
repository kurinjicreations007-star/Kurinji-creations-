// Turns a backup from the admin (Shop health, Download a backup) into SQL that fills a NEW, EMPTY shop database.
//   node scripts/restore-backup.mjs backup.json > restore.sql
// First run every file in supabase/migrations there. Then run restore.sql with psql, or in the SQL editor if it is small.
// It stops by itself if the database already holds orders, accounts or staff. Everyone sets a new password afterwards, because passwords are not in a backup.
import { readFileSync } from "node:fs";

const b = JSON.parse(readFileSync(process.argv[2], "utf8"));
if (b.version !== 1 || !b.tables?.products) throw new Error("This is not a backup of the shop.");
const text = (v) => `'${(typeof v === "string" ? v : JSON.stringify(v)).replace(/'/g, "''")}'`;
const name = (v) => `"${v.replace(/"/g, '""')}"`;
const names = Object.keys(b.tables);
console.log(`set standard_conforming_strings = on;
begin;
do $$ begin if exists (select 1 from public.store_orders) or exists (select 1 from public.store_admins) or exists (select 1 from auth.users) then raise exception 'This database is already in use. Restore only into a new, empty one.'; end if; end $$;
-- Rows go in as they were: no rules run, no messages are sent and no stock is counted again.
set local session_replication_role = replica;
create function pg_temp.fill(t regclass, rows jsonb) returns void language plpgsql as $f$
declare cols text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum) into cols from pg_attribute where attrelid = t and attnum > 0 and not attisdropped and attgenerated = '';
  execute format('insert into %s (%s) overriding system value select %s from jsonb_populate_recordset(null::%s, $1)', t, cols, cols, t) using rows;
end $f$;
truncate ${names.map((t) => `public.${name(t)}`).join(", ")};
insert into auth.users (instance_id, id, aud, role, email, phone, created_at, updated_at, email_confirmed_at, phone_confirmed_at, encrypted_password, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change)
  select '00000000-0000-0000-0000-000000000000', (a->>'id')::uuid, 'authenticated', 'authenticated', a->>'email', nullif(a->>'phone', ''), (a->>'created_at')::timestamptz, now(), (a->>'confirmed_at')::timestamptz, (a->>'phone_confirmed_at')::timestamptz, '', '{"provider":"email","providers":["email"]}', '{}', '', '', '', '' from jsonb_array_elements(${text(b.accounts)}::jsonb) a;`);
for (const t of names) if (b.tables[t].length) console.log(`select pg_temp.fill('public.${name(t)}', ${text(b.tables[t])}::jsonb);`);
for (const [s, v] of Object.entries(b.sequences)) console.log(`select setval('public.${name(s)}', ${BigInt(v)});`);
console.log("commit;");
