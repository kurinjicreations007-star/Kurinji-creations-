# Test plan

`npm test` makes a database from nothing, fills it with test products, builds the site against it and runs everything below in a real browser. Outside services are stand-ins (`scripts/local-stack/gateway.mjs`). It takes about two minutes and runs on GitHub for every change.

| File | Covers |
| --- | --- |
| `lib.spec.ts` | Search with typing mistakes, filters, spreadsheet, PIN codes, invoices |
| `shop.spec.ts` | Finding, choosing and saving pieces, bag, WhatsApp order |
| `orders.spec.ts` | Prices, coupons, last piece, paying, failed payments, refunds |
| `accounts.spec.ts` | Sign-in, addresses, own orders only, returns, invoices, deleting an account |
| `admin.spec.ts`, `manage.spec.ts` | Every admin screen, and that each role can do only its own work |
| `connect.spec.ts` | Messages, stock alerts, courier, statistics only after a yes, search engines |
| `care.spec.ts` | Content rules, problem list, health check, backup and restore |

Pages are also checked for accessibility (WCAG 2.2 AA, by axe) and for sideways scrolling from 320 to 1440 pixels wide.

## By hand, before selling on the site

Stand-ins cannot prove that the real services agree. Do each of these once with real accounts:

- [ ] Sign in at `/admin` on your phone. Add a product with your own photo and see it in the shop.
- [ ] Order by WhatsApp from a phone. The message arrives with the right pieces and prices.
- [ ] Shop health says Good for the secret key and the daily clean-up.
- [ ] Cash on delivery: order, pack, send, deliver, cancel a second one.
- [ ] UPI QR code: scan it from a second phone, see your own name, pay a small order, enter the number, confirm it under Orders. Try the "Open my UPI app" button on an Android phone and an iPhone.
- [ ] Razorpay in test mode: pay, fail, close the window, refund. Then one small real payment and its refund.
- [ ] Afterwards, Shop health lists nothing starting with "Blocked". If it does, add that address to `src/lib/csp.ts`.
- [ ] An email arrives in Gmail and not in spam, and its link opens the order.
- [ ] A WhatsApp message arrives after ticking the box, and none without it.
- [ ] Shiprocket: book, check the label and the cash amount, see "delivered" arrive.
- [ ] Your accountant reads the first invoice. A lawyer reads the policy pages.
- [ ] iPhone with Safari and an older Android phone: shop, bag, checkout. The automatic tests use Chrome only.
