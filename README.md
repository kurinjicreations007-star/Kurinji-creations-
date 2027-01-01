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

## Guides

- [Running the shop](docs/running-the-shop.md), for the owner
- [How it is built](docs/architecture.md)
- [Publishing, backups and recovering](docs/deploy.md)
- [The site's own addresses](docs/api.md)
- [Test plan](docs/testing.md), with what to try by hand before selling on the site

## How it fits together

| Part | Where |
| --- | --- |
| Pages | `src/app` (shop, product, bag, checkout, saved, admin) |
| Search: typing mistakes, Tamil and Hindi names | `src/lib/search.ts` |
| Filters, sorting, suggestions | `src/lib/filter.ts` |
| Bag, saved and recently seen, kept in the browser | `src/lib/store.ts` |
| Reading products | `src/lib/pieces.ts`, from the database function `shop_catalogue()` |
| Saving products | `src/app/admin`, through the database function `save_product()` |
| Products as a spreadsheet | `src/lib/catalogue-csv.ts` |
| Sales figures | database function `shop_report()` |
| Prices, orders, stock and refunds | database functions `price_cart()`, `place_order()` and those after them |
| Taking payments | `src/app/api`, `src/lib/razorpay.ts` |
| Messages to customers | written down by the database in `outgoing_messages`, sent by `src/lib/messages.ts`, worded in `src/lib/message-text.ts` |
| Booking a courier | `src/lib/shiprocket.ts`, `src/app/api/admin/courier` |
| Visitor statistics, only after a yes | `src/lib/track.ts`, `src/components/tracking.tsx` |
| Product list for Google and Meta | `/feed.xml`, `src/lib/feed.ts` |
| Policy pages | `src/app/{contact,shipping,returns,terms,privacy}`, with the facts from Shop details in the admin |
| Problems, health and backup | `src/lib/problems.ts`, `src/app/admin/health.tsx`, `scripts/restore-backup.mjs` |
| What browsers may load | `src/lib/csp.ts`, `src/proxy.ts` |
| Database | `supabase/migrations`, in order, on an empty Supabase project |

The whole catalogue is loaded at once and searched in the page, which is quick for some hundreds of products. Past about a thousand, move the search into the database.

The database is in Ireland, so `vercel.json` runs the server side of the site in Dublin, next to it. Sample pieces are stored switched off, with `is_sample`: they are shown but cannot be sold.

## Take orders on the site

1. In Vercel, add the secret variables listed in `.env.example`, then redeploy.
2. In Razorpay, add a webhook to `https://your-site/api/pay/webhook` for `payment.captured`, `order.paid` and `payment.failed`, with the same secret as `RAZORPAY_WEBHOOK_SECRET`.
3. At `/admin`, set the delivery charge, PIN codes and cash on delivery.

The server works out every price again from the database, so nothing a browser sends can change one. Stock is held for 30 minutes while a customer pays, then given back.

## Manage the shop

Open `/admin` and sign in. Each person sees only the screens their role allows, and the database refuses the rest whatever the browser sends (`has_perm()`, mirrored in `src/app/admin/db.ts`).

| Role | Can use |
| --- | --- |
| Owner | Everything, including staff, delivery charges and payment |
| Manager | Overview, orders, refunds, products, stock, customers, reviews, coupons, shop message |
| Support | Orders (cancelling, answering returns), customers, reviews and questions |
| Warehouse | Orders (packing, sending, receiving), stock |

To add the first owner, create their account in Supabase, then run this in its SQL editor. After that, owners add people under Staff.

```sql
insert into store_admins (user_id) select id from auth.users where email = 'their@email';
```

To add or change many products, use the spreadsheet under Products: download it, change it, save it as "CSV UTF-8" and choose it again. Columns you remove and products you leave out stay as they are. Nothing is saved until the file has no mistakes.

The overview counts visits as daily totals only. No record of who visited is kept.

Run new migrations before deploying the code that needs them, because the site cannot be built without them. The WhatsApp number and Instagram link are in `src/data/shop.ts`.

## Connect other services

All of these are optional and off until their variables from `.env.example` are in Vercel. Shop details in the admin shows which are on. They were built against stand-ins, not the real services, so try each one with an order of your own first.

1. **Emails (Resend).** Confirm a domain you own at resend.com; a `vercel.app` address cannot send email. Customers then hear when an order is placed, sent, delivered, cancelled or refunded, and can ask to be told when a piece is back. New orders are also sent to the shop's own email.
2. **WhatsApp.** In WhatsApp Manager, create the templates shown under Shop details, with exactly those names and words. Only customers who tick the box at checkout get these messages.
3. **Shiprocket.** Create an API user (Settings, API). Add a webhook to `https://your-site/api/parcel-news` with your `SHIPROCKET_WEBHOOK_TOKEN` as its token. A parcel reported as delivered moves the order on; one on its way back is shown to staff, who decide. Check on the first cash on delivery parcel that Shiprocket collects the same amount as the order.
4. **Google and Meta.** Enter the ids under Shop details. Give `https://your-site/feed.xml` to Google Merchant Center and Meta Commerce Manager once customers can pay on the site, because Google expects that.

Messages that could not be sent are tried again up to five times, when something else is sent or by the daily clean-up (`vercel.json`). Nothing older than two days is sent.

## Logo

`public/brand/logo-original.jpg` is the logo as supplied. `logo.webp`, `emblem.webp` and `wordmark.webp` are cut from that picture with the background removed; nothing is redrawn. The colours in `src/app/globals.css` come from it.

## Customer accounts

Customers sign in at `/account` to see orders, ask for returns, print invoices and keep addresses and saved pieces. In Supabase, under Authentication:

1. URL Configuration: set the Site URL to the shop's address and add `https://your-site/account` and `https://your-site/admin` to the redirect URLs.
2. Emails: connect your own email sender (SMTP). The built-in one is only for trying things out, so customers would not get the link that confirms their account.
3. Optional: switch on Google, or Phone with an SMS provider. Their buttons then appear on the sign-in page by themselves.

Invoices are made when an order is marked as sent. They show GST only once a GSTIN is entered under Delivery and payment in the admin, and each product has its own GST rate and HSN code. Have an accountant check the first one.
