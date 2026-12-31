# Kurinji Creations

The shop website for Kurinji Creations. Customers choose pieces, fill in their address, and the site writes the order as a WhatsApp message for them to send. Products are managed at `/admin` and stored in Supabase.

## Run it

Needs Node.js 22.

```bash
npm install
npm run dev                      # http://localhost:3000
npm test                         # builds, then tests ordering, admin, layout and accessibility on a stand-in database
```

To put it online, import the repository in Vercel; it publishes from `main`. Set `NEXT_PUBLIC_SITE_URL` only if link previews should use a different address.

## Manage products

Open `/admin` and sign in with an admin email and password. There you can add, edit, hide and delete products, change prices, upload photos and mark pieces sold out. The shop shows changes straight away.

Products are in the `shop_pieces` table and photos in the `shop-pieces` bucket of the Supabase project named in `src/lib/supabase.ts`. The database itself refuses changes from anyone who is not in `store_admins`. To add another admin, they need an account in that project; then run this in the Supabase SQL editor:

```sql
insert into store_admins (user_id) select id from auth.users where email = 'their@email';
```

The table is created by `supabase/migrations/202612310001_shop_pieces.sql`. Run it before deploying to a new Supabase project, because the site cannot be built without it.

The WhatsApp number, Instagram link and list of types are in `src/data/shop.ts`.

## Logo

`public/brand/logo-original.jpg` is the logo as supplied. `logo.webp`, `emblem.webp` and `wordmark.webp` are cut from that picture with the background removed; nothing is redrawn. The colours in `src/app/globals.css` come from it.
