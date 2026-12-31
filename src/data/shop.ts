/** Contact details and categories. The pieces themselves are managed at /admin. */

export const shop = {
  name: "Kurinji Creations",
  /** Country code and number, digits only. Orders are sent here on WhatsApp. */
  whatsapp: "919345858353",
  instagram: "https://www.instagram.com/kurinji_creations_/",
  /** For link previews and the sitemap. Vercel supplies its own address unless NEXT_PUBLIC_SITE_URL is set. */
  url: (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, ""),
};

export const categories = [
  { slug: "necklaces", name: "Necklaces" },
  { slug: "earrings", name: "Earrings" },
  { slug: "rings", name: "Rings" },
  { slug: "bangles-bracelets", name: "Bangles and bracelets" },
  { slug: "anklets", name: "Anklets" },
  { slug: "hair", name: "Hair accessories" },
] as const;

export type Picture = { src: string; alt: string };
export type Piece = {
  slug: string;
  name: string;
  category: string;
  /** Whole rupees. */
  price: number;
  summary: string;
  details: string[];
  /** Main picture first. */
  images: Picture[];
  /** What the customer chooses, if anything. */
  options?: { label: string; values: string[] };
  soldOut: boolean;
  /** One of the example pieces the site was built with. */
  sample: boolean;
};

export const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name;
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const whatsappLink = (text: string) => `https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(text)}`;
