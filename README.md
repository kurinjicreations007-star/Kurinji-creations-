# Kurinji Creations

The shop website for Kurinji Creations. Customers find pieces, fill in their address, and the site writes the order as a WhatsApp message for them to send. Products are managed at `/admin` and stored in Supabase.

## Run it

Needs Node.js 22. The tests also need PostgreSQL 16 (Linux).

```bash
npm install
npm run dev      # http://localhost:3000, reading the live shop
npm test         # starts a local copy of the database from nothing, builds against it, runs every test
```

`npm test` never touches the live database. To put the site online, import the repository in Vercel; it publishes from `main`. Set `NEXT_PUBLIC_SITE_URL` only if link previews should use a different address.

## How it fits together

| Part | Where |
| --- | --- |
| Pages | `src/app` (shop, product, bag, checkout, saved, admin) |
| Search: typing mistakes, Tamil and Hindi names | `src/lib/search.ts` |
| Filters, sorting, suggestions | `src/lib/filter.ts` |
| Bag, saved and recently seen, kept in the browser | `src/lib/store.ts` |
| Reading products | `src/lib/pieces.ts`, from the database function `shop_catalogue()` |
| Saving products | `src/app/admin`, through the database function `save_product()` |
| Database | `supabase/setup/catalogue.sql`, then `supabase/migrations` in order |

The whole catalogue is loaded at once and searched in the page, which is quick for some hundreds of products. Past about a thousand, move the search into the database (`search_products()` is already there).

An earlier website uses the same database. Sample pieces are stored switched off, with `is_sample`, so that site and its checkout cannot show or sell them. The older `shop_pieces` table is no longer read; it is kept as a copy.

## Manage products

Open `/admin` and sign in with an admin email and password. There you can add, edit, hide and delete products, and set prices, stock, sizes, colours and photos. The shop shows changes straight away.

The database itself refuses changes from anyone who is not shop staff. To add another admin, they need an account in the Supabase project; then run this in its SQL editor:

```sql
insert into store_admins (user_id) select id from auth.users where email = 'their@email';
```

Run new migrations before deploying the code that needs them, because the site cannot be built without them. The WhatsApp number and Instagram link are in `src/data/shop.ts`.

## Logo

`public/brand/logo-original.jpg` is the logo as supplied. `logo.webp`, `emblem.webp` and `wordmark.webp` are cut from that picture with the background removed; nothing is redrawn. The colours in `src/app/globals.css` come from it.
