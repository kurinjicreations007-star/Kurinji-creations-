# Publishing and recovering

## Publish a change

1. Work on a branch. GitHub runs every test (`.github/workflows/check.yml`).
2. Changes to the database come first: take a backup (admin, Shop health), then run the new files in `supabase/migrations` in order, each once. They only add, so the live site keeps working meanwhile.
3. Merge to `main`. Vercel builds and publishes it. If the build fails, the old version stays up.
4. Open `/api/health`, the home page, one piece and the checkout.

**Undo:** in Vercel, open Deployments, choose the last good one and press Instant Rollback. Leave the database as it is, because older code works with newer tables.

## Settings in Vercel

`.env.example` explains each variable. None is needed for a shop that sells by WhatsApp. For orders on the site add `SUPABASE_SERVICE_ROLE_KEY`, and check under Shop health that it says Good. After changing a variable, redeploy.

Values that start with `NEXT_PUBLIC_` can be read by every visitor. Never put a secret in one.

## Watch the shop

- **Shop health** in the admin lists problems. With email connected, the shop's address gets at most one email a day about problems on the server.
- Point a free uptime service, such as UptimeRobot, at `https://your-site/api/health`. It writes to you when the shop cannot be reached, which the shop itself cannot do.
- On Supabase's free plan a project is paused after about a week without use. Visitors and the daily clean-up normally prevent that. If it happens, press Restore in Supabase.

## Backups

Supabase's free plan keeps no backups you can download. Use Download a backup under Shop health every month and before big changes; the paid plan also keeps daily ones. The file holds customers' details: keep it private and never put it in this repository, which is public.

**Restore** into a new, empty Supabase project, never over the old one:

1. Run every file in `supabase/migrations`, in order.
2. `node scripts/restore-backup.mjs backup.json > restore.sql`, then `psql "the project's connection string" -f restore.sql`. It refuses a database that is in use.
3. Upload the photos again to the `shop-pieces` bucket under the same names if the old project is gone, and replace the old project's address in `product_images` and `banners`.
4. Set `NEXT_PUBLIC_SHOP_DB_URL`, `NEXT_PUBLIC_SHOP_DB_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel and redeploy.
5. Everyone, staff included, presses "I forgot my password" and chooses a new one. That needs working sign-in emails (README, Customer accounts).

`npm test` does this restore every time and compares every table.

## If a key leaks

Make a new one at that service, put it in Vercel, redeploy, then switch the old one off. For the database: Supabase, Settings, API keys.
