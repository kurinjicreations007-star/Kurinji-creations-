# How the shop is built

```
Visitor's browser ──► Vercel: Next.js site (Ireland) ──► Supabase: Postgres, sign-in, photos (Ireland)
                         │
                         ├─► Razorpay     payments and refunds
                         ├─► Resend       emails
                         ├─► WhatsApp     order news
                         └─► Shiprocket   couriers
```

The admin runs in the browser and talks to Supabase directly with the person's own sign-in. Everything else that changes data goes through `src/app/api`.

## Choices that matter

- **The database decides.** Prices, discounts, stock, order steps and permissions are database functions in `supabase/migrations`. A browser or the site can ask, but cannot change the outcome. Every table has row level security.
- **Two keys.** The publishable key is public and can read only what visitors may see. The secret key exists only on the server (`src/lib/server.ts`). Without it the shop still works and takes orders by WhatsApp.
- **Pages are made ahead of time** and kept for five minutes. Saving in the admin refreshes them at once. If the database is down, visitors keep getting the last good page.
- **Stock is held, not guessed.** Placing an order locks the rows it needs, so two people cannot buy the last piece. An unpaid order gives its stock back after 30 minutes.
- **Payment is believed only from Razorpay.** The signature, the payment itself and its amount are all checked. The browser and the webhook end in the same step, which is safe to repeat.
- **Messages are written down first** in `outgoing_messages`, in the same step as the change they are about, and sent afterwards. A slow mail service never holds up an order.

## An order, start to end

1. `/api/quote` shows the price of the bag. `/api/order` works it out again and refuses if it differs from what the customer saw.
2. Cash on delivery: the order is confirmed. UPI QR code: the customer pays the shop's own UPI ID and enters the payment number (`/api/pay/upi`), and the order waits until staff find the money and press "The money is here" (`confirm_upi`). Online: a Razorpay payment opens, and `/api/pay/verify` or `/api/pay/webhook` confirms it.
3. Staff pack it, then book Shiprocket or enter a courier. The invoice number is given when it is sent.
4. Delivery is recorded by staff or by the courier's webhook. Cash is counted as paid then.
5. Returns are asked for in the account, decided by staff, and refunded by a person. Nothing refunds by itself.

## Security

| Risk | What stops it |
| --- | --- |
| Changed prices or quantities | Recalculated in the database |
| Reading someone else's order | Needs the order's id and its private token, or the owner's sign-in |
| Staff doing more than their role allows | `has_perm()` in the database |
| Guessing coupons, flooding orders | Limits counted in the database (`hit_rate_limit`) |
| Scripts slipped into a page | Content rules in `src/lib/csp.ts`. Strict in the admin. Shop pages are made ahead of time, so there they limit where scripts come from but still allow inline ones |
| False payment or courier messages | Signature or shared token, compared in constant time |
| Secrets in the code | None: `.env` files are ignored, and the code names variables only |

## When something breaks

Server errors go to Vercel's log in full, and as one line without personal details to `site_problems`, which the owner sees under Shop health. Errors in a visitor's browser are sent to `/api/trouble` the same way.
