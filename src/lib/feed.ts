import { shop, type Piece } from "@/data/shop";
import type { Selling } from "./selling";

const x = (v: string) => v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n: number) => `${n.toFixed(2)} INR`;
const whole = (src: string) => (src.startsWith("/") ? shop.url + src : src);
/** The products for Google Merchant Center and for Meta's catalogue, which reads the same format. Samples are left out, because they are not for sale. */
export function feed(pieces: Piece[], s: Pick<Selling, "delivery" | "freeAbove" | "zones">) {
  const items = pieces.filter((p) => !p.sample).flatMap((p) => (p.variants.length ? p.variants : [undefined]).map((v) => {
    const price = v?.price ?? p.price, off = !!p.mrp && p.mrp > price, hair = p.type.slug.startsWith("hair"), colour = v?.colour ?? p.colour;
    const tags: [string, string | undefined][] = [
      ["id", v?.id ?? p.id], ["item_group_id", v && p.variants.length > 1 ? p.id : undefined], ["title", [p.name, v?.colour, v?.size].filter(Boolean).join(", ").slice(0, 150)], ["description", ([p.summary, ...p.details].filter(Boolean).join(" ") || p.name).slice(0, 5000)],
      ["link", `${shop.url}/piece/${p.slug}${v ? `?choice=${v.id}` : ""}`], ["image_link", whole(p.images[0].src)], ...p.images.slice(1, 11).map((i): [string, string] => ["additional_image_link", whole(i.src)]),
      ["availability", (v?.stock ?? p.stock) > 0 ? "in_stock" : "out_of_stock"], ["price", money(off ? p.mrp! : price)], ["sale_price", off ? money(price) : undefined], ["condition", "new"], ["brand", shop.name], ["identifier_exists", "no"],
      ["google_product_category", hair ? "Apparel & Accessories > Clothing Accessories > Hair Accessories" : "Apparel & Accessories > Jewelry"], ["product_type", p.type.name],
      ["color", colour], ["size", v?.size], ["material", p.material], ["gender", ({ women: "female", men: "male" } as Record<string, string>)[p.audience] ?? "unisex"], ["age_group", p.audience === "kids" ? "kids" : "adult"],
    ];
    // Where the charge depends on the area, it is set in Merchant Center instead.
    const ship = s.zones ? "" : `<g:shipping><g:country>IN</g:country><g:price>${money(s.freeAbove !== null && price >= s.freeAbove ? 0 : s.delivery)}</g:price></g:shipping>`;
    return `<item>${tags.map(([k, t]) => (t ? `<g:${k}>${x(t)}</g:${k}>` : "")).join("")}${ship}</item>`;
  }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${x(shop.name)}</title><link>${x(shop.url)}</link><description>Handcrafted jewellery and accessories</description>\n${items.join("\n")}\n</channel></rss>\n`;
}
