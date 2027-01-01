# Kurinji Creations

The shop website for Kurinji Creations. Customers find pieces, and pay online or on delivery; until that is set up, the site writes the order as a WhatsApp message for them to send. Products and orders are managed at `/admin` and stored in Supabase.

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
| Prices, orders, stock and refunds | database functions `price_cart()`, `place_order()` and those after them |
| Taking payments | `src/app/api`, `src/lib/razorpay.ts` |
| Database | `supabase/migrations`, in order, on an empty Supabase project |

The whole catalogue is loaded at once and searched in the page, which is quick for some hundreds of products. Past about a thousand, move the search into the database.

The database is in Ireland, so `vercel.json` runs the server side of the site in Dublin, next to it. Sample pieces are stored switched off, with `is_sample`: they are shown but cannot be sold.

## Take orders on the site

1. In Vercel, add the secret variables listed in `.env.example`, then redeploy.
2. In Razorpay, add a webhook to `https://your-site/api/pay/webhook` for `payment.captured`, `order.paid` and `payment.failed`, with the same secret as `RAZORPAY_WEBHOOK_SECRET`.
3. At `/admin`, set the delivery charge, PIN codes and cash on delivery.

The server works out every price again from the database, so nothing a browser sends can change one. Stock is held for 30 minutes while a customer pays, then given back.

## Manage products

Open `/admin` and sign in with an admin email and password. There you can add, edit, hide and delete products, and set prices, stock, sizes, colours and photos. The shop shows changes straight away.

The database itself refuses changes from anyone who is not shop staff. To add another admin, they need an account in the Supabase project; then run this in its SQL editor:

```sql
insert into store_admins (user_id) select id from auth.users where email = 'their@email';
```

Run new migrations before deploying the code that needs them, because the site cannot be built without them. The WhatsApp number and Instagram link are in `src/data/shop.ts`.

## Logo

`public/brand/logo-original.jpg` is the logo as supplied. `logo.webp`, `emblem.webp` and `wordmark.webp` are cut from that picture with the background removed; nothing is redrawn. The colours in `src/app/globals.css` come from it.

## Customer accounts

Customers sign in at `/account` to see orders, ask for returns, print invoices and keep addresses and saved pieces. In Supabase, under Authentication:

1. URL Configuration: set the Site URL to the shop's address and add `https://your-site/account` and `https://your-site/admin` to the redirect URLs.
2. Emails: connect your own email sender (SMTP). The built-in one is only for trying things out, so customers would not get the link that confirms their account.
3. Optional: switch on Google, or Phone with an SMS provider. Their buttons then appear on the sign-in page by themselves.

Invoices are made when an order is marked as sent. They show GST only once a GSTIN is entered under Delivery and payment in the admin, and each product has its own GST rate and HSN code. Have an accountant check the first one.
