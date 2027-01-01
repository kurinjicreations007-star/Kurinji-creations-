# The site's own addresses

All take and return JSON. An error is `{ "error": "words for the person" }`. Limits are per internet address.

| Address | Who | What it does | Limit |
| --- | --- | --- | --- |
| `GET /api/health` | Anyone | `{ "ok": true }`, or 503 when the shop cannot be read. With the owner's sign-in also `secret`: `works`, `wrong` or `missing` | |
| `POST /api/quote` | Anyone | Price of a bag: `items`, `coupon`, `pincode`, `delivery`, `payment_method`, `phone` | 300 in 10 min, 120 with a coupon |
| `POST /api/order` | Anyone | Places an order: the same, plus `address`, `note`, `whatsapp`, `expected` (total seen, in paise) and `key` (the same key never orders twice) | 20 in 15 min |
| `POST /api/pay/verify` | Order link | Confirms a payment: `id`, `token`, Razorpay's three values | 30 in 10 min |
| `POST /api/pay/resume` | Order link | Opens the payment again | 30 in 10 min |
| `POST /api/pay/release` | Order link | Gives up an unpaid order and its stock | 30 in 10 min |
| `POST /api/pay/webhook` | Razorpay | Payments and refunds. Header `x-razorpay-signature` | |
| `POST /api/parcel-news` | Shiprocket | `awb`, `current_status`. Header `x-api-key` | |
| `POST /api/notify-me` | Anyone | One email when a piece is back: `email`, `product`, `variant` | 10 an hour |
| `POST /api/trouble` | The shop's own pages | A page broke, or the browser blocked an address. Always 204 | 20 in 10 min |
| `POST /api/refresh` | Staff | Shows saved changes now | |
| `POST /api/messages` | Staff: orders | Sends waiting messages now | |
| `POST /api/admin/refund` | Staff: refunds | Sends one refund: `id`, and `reference` for a bank transfer | |
| `POST /api/admin/courier` | Staff: fulfil | Books Shiprocket: `id`, `weight` (g), `length`, `breadth`, `height` (cm) | |
| `GET /api/cron` | Vercel | Daily clean-up. Header `Authorization: Bearer CRON_SECRET` | |
| `GET /feed.xml` | Anyone | Product list for Google and Meta | |

An order link is the order's `id` with its `token`. Staff send `Authorization: Bearer` and their sign-in.

An item is `{ "product_id", "variant_id", "quantity" }`. Prices sent by a browser are ignored. Money is in paise: 100 paise are ₹1.
