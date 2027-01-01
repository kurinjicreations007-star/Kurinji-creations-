/** Contact details and categories. The pieces themselves are managed at /admin. */

export const shop = {
  name: "Kurinji Creations",
  /** Country code and number, digits only. Orders are sent here on WhatsApp. */
  whatsapp: "919345858353",
  instagram: "https://www.instagram.com/kurinji_creations_/",
  /** For link previews and the sitemap. Vercel supplies its own address unless NEXT_PUBLIC_SITE_URL is set. */
  url: (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, ""),
};

/** Shown instead of the name in the database, where the shop sells more under one type. */
const typeNames: Record<string, string> = { bracelets: "Bangles and bracelets", "hair-clips": "Hair accessories" };
export const typeName = (slug: string, name: string) => typeNames[slug] ?? name;

export const occasions = ["Everyday", "Festive", "Wedding", "Gift"] as const;
export const audiences = { women: "Women", men: "Men", kids: "Children" } as const;

export type Picture = { src: string; alt: string };
export type Variant = { id: string; colour?: string; size?: string; price: number; stock: number };
/** All prices are in rupees. */
export type Piece = {
  id: string; slug: string; name: string; summary: string; details: string[];
  type: { slug: string; name: string; order: number };
  price: number;
  /** The price before a discount, when there is one. */
  mrp?: number;
  stock: number; low: number;
  /** Main picture first. */
  images: Picture[];
  /** Empty when there is nothing to choose. */
  variants: Variant[]; sizeLabel: string;
  colour?: string; material?: string; audience: string; occasions: string[]; tags: string[];
  facts: [string, string][];
  video?: string;
  rating?: number; ratings: number; popularity: number; sold: number; created: string;
  /** One of the example pieces the site was built with. */
  sample: boolean;
  /** Days to return it after delivery. 0 means it cannot be returned. */
  returnDays: number;
  /** Words for search engines, when they differ from the name and description. */
  seoTitle?: string; seoDescription?: string;
};

/** The types that have something to show, in shop order. */
export const typesOf = (pieces: Piece[]) => [...new Map(pieces.map((p) => [p.type.slug, p.type])).values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
export const coloursOf = (p: Piece) => [...new Set([p.colour, ...p.variants.map((v) => v.colour)].filter((c): c is string => !!c))];
export const priceFrom = (p: Piece) => p.variants.length ? Math.min(...p.variants.map((v) => v.price)) : p.price;
export const pricesVary = (p: Piece) => new Set(p.variants.map((v) => v.price)).size > 1;
export const percentOff = (p: Piece) => (p.mrp && p.mrp > priceFrom(p) ? Math.floor((1 - priceFrom(p) / p.mrp) * 100) : 0);
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const whatsappLink = (text: string) => `https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(text)}`;
