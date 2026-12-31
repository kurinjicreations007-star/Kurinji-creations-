# Kurinji Creations

The shop website for Kurinji Creations. Customers choose pieces, fill in their address, and the site writes the order as a WhatsApp message for them to send. There is no database, account or payment key to set up.

## Run it

Needs Node.js 22.

```bash
npm install
npm run dev                      # http://localhost:3000
npm run build && npm test        # browser tests of ordering, layout and accessibility
```

To put it online, import the repository in Vercel; it publishes from `main`. Set `NEXT_PUBLIC_SITE_URL` only if link previews should use a different address.

## Add your own pieces

Everything you may want to change is in `src/data/shop.ts`: WhatsApp number, Instagram, categories, pieces, prices and sizes.

1. Put the photos in `public/pieces`. Upright photos (4:5) on a dark blue or black cloth suit the site best.
2. Copy one of the entries in `pieces`, change the text, price and photo names, and leave out `sample: true`.
3. Delete the sample entries. The "Sample catalogue" note disappears when none are left.

Set `soldOut: true` on a piece to stop orders for it.

## Logo

`public/brand/logo-original.jpg` is the logo as supplied. `logo.webp`, `emblem.webp` and `wordmark.webp` are cut from that picture with the background removed; nothing is redrawn. The colours in `src/app/globals.css` come from it.
