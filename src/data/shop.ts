/** Everything about the shop that you may want to change: contact details, categories and pieces. */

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
export type CategorySlug = (typeof categories)[number]["slug"];

export type Piece = {
  slug: string;
  name: string;
  category: CategorySlug;
  /** Whole rupees. */
  price: number;
  /** One sentence, shown under the name. */
  summary: string;
  details: string[];
  /** Files in public/pieces, main picture first, with a description for people who cannot see it. */
  images: { file: string; alt: string }[];
  /** What the customer chooses, if anything. */
  options?: { label: string; values: string[] };
  soldOut?: boolean;
  /** True for the example pieces the site was built with. Remove the line once the piece is real. */
  sample?: boolean;
};

const ringSizes = { label: "Ring size (Indian)", values: ["8", "10", "12", "14", "16", "18", "20"] };
const pictures = (slug: string, main: string, second: string) => [
  { file: `${slug}-1.webp`, alt: main },
  { file: `${slug}-2.webp`, alt: second },
];

export const pieces: Piece[] = [
  {
    slug: "lotus-pendant", name: "Lotus pendant", category: "necklaces", price: 2490, sample: true,
    summary: "Nine layered petals around one long blue stone, on a link chain.",
    details: ["Blue enamel petals edged in silver tone", "Small clear stones along three petals", "Comes on its own chain"],
    images: pictures("lotus-pendant", "Blue and silver lotus pendant on a link chain", "Close view of the layered petals and centre stone"),
  },
  {
    slug: "infinity-necklace", name: "Lotus infinity necklace", category: "necklaces", price: 2890, sample: true,
    summary: "Two strands, one blue and one silver, crossing behind a small lotus.",
    details: ["Twin-strand infinity loop", "Lotus at the crossing with a blue centre stone", "Chain joins at both sides so the loop stays level"],
    images: pictures("infinity-necklace", "Necklace with a blue and silver infinity loop and a small lotus", "Close view of the lotus over the crossing strands"),
  },
  {
    slug: "lotus-jhumkas", name: "Lotus jhumkas", category: "earrings", price: 1890, sample: true,
    summary: "A lotus stud above a polished dome, finished with blue and pearl drops.",
    details: ["Ten small enamel petals around each dome", "Alternating blue and pearl beads at the rim", "Sold as a pair"],
    images: pictures("lotus-jhumkas", "Pair of silver jhumka earrings with lotus tops", "Close view of the dome, petals and bead drops"),
  },
  {
    slug: "petal-drops", name: "Petal drops", category: "earrings", price: 1490, sample: true,
    summary: "One oval blue stone hanging free inside a petal of clear stones.",
    details: ["Open petal frame", "Round clear stone above", "Hook fitting, sold as a pair"],
    images: pictures("petal-drops", "Pair of drop earrings with blue oval stones in petal frames", "Close view of one petal drop"),
  },
  {
    slug: "lotus-studs", name: "Lotus studs", category: "earrings", price: 1290, sample: true,
    summary: "The lotus on its own, sized to sit on the lobe.",
    details: ["Layered petals in blue and silver tone", "Blue centre stone", "Sold as a pair"],
    images: pictures("lotus-studs", "Pair of blue and silver lotus stud earrings", "Close view of one lotus stud"),
  },
  {
    slug: "blue-halo-ring", name: "Blue halo ring", category: "rings", price: 1990, sample: true, options: ringSizes,
    summary: "An oval blue stone in a ring of small clear ones.",
    details: ["Oval centre stone", "Clear stone halo and shoulders", "Flat, polished band"],
    images: pictures("blue-halo-ring", "Silver ring with an oval blue stone and clear halo", "The same ring from the side, showing the raised setting"),
  },
  {
    slug: "twin-strand-ring", name: "Twin strand ring", category: "rings", price: 990, sample: true, options: ringSizes,
    summary: "A blue strand and a silver strand, twisted all the way round.",
    details: ["Rounded strands, comfortable for daily wear", "Same twist as the twin strand bangles"],
    images: pictures("twin-strand-ring", "Ring made of twisted blue and silver strands", "The twisted ring standing on edge"),
  },
  {
    slug: "blue-line-band", name: "Blue line band", category: "rings", price: 1690, sample: true, options: ringSizes,
    summary: "Blue and clear stones in turn, set all the way round.",
    details: ["Stones sit low in the band", "Stacks with the twin strand ring"],
    images: pictures("blue-line-band", "Silver band set with alternating blue and clear stones", "The band standing on edge"),
  },
  {
    slug: "twin-strand-bangle", name: "Twin strand bangles", category: "bangles-bracelets", price: 2190, sample: true,
    options: { label: "Bangle size", values: ["2.2", "2.4", "2.6", "2.8"] },
    summary: "Two slim bangles, each twisted from a blue and a silver strand.",
    details: ["Set of two", "Closed bangle, slides over the hand"],
    images: pictures("twin-strand-bangle", "Two bangles twisted from blue and silver strands", "The bangles seen from the side"),
  },
  {
    slug: "infinity-bracelet", name: "Infinity bracelet", category: "bangles-bracelets", price: 1590, sample: true,
    summary: "The twin-strand infinity loop on a fine link chain.",
    details: ["Loop is blue on one side and silver on the other", "Link chain bracelet"],
    images: pictures("infinity-bracelet", "Chain bracelet with a blue and silver infinity loop", "Close view of the infinity loop"),
  },
  {
    slug: "petal-anklet", name: "Petal anklet", category: "anklets", price: 1390, sample: true,
    summary: "Small blue petals and pearl beads along a link chain.",
    details: ["Petal and pearl drops in turn", "Sold singly"],
    images: pictures("petal-anklet", "Chain anklet with blue petal and pearl drops", "Close view of one petal drop between pearls"),
  },
  {
    slug: "lotus-hairpin", name: "Lotus hairpin", category: "hair", price: 1190, sample: true,
    summary: "A full lotus on a two-pronged pin that holds a bun in place.",
    details: ["Waved prongs for grip", "Blue centre stone"],
    images: pictures("lotus-hairpin", "Two-pronged hairpin topped with a blue and silver lotus", "Close view of the lotus on the hairpin"),
  },
];

export const hasSamples = pieces.some((p) => p.sample);
export const findPiece = (slug: string) => pieces.find((p) => p.slug === slug);
export const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name;
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const whatsappLink = (text: string) => `https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(text)}`;
