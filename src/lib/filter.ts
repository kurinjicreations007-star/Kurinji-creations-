import { audiences, coloursOf, percentOff, priceFrom, typesOf, type Piece } from "@/data/shop";
import { search } from "./search";

export type Params = Record<string, string | string[] | undefined>;
export const pageSize = 24;
export const sorts = { featured: "Featured", match: "Best match", new: "Newest", popular: "Most popular", low: "Price, low to high", high: "Price, high to low", rating: "Best rated", offer: "Biggest discount" } as const;
export type SortKey = keyof typeof sorts;

/** Every list a customer can tick, and where a piece's values come from. */
export const lists = {
  colour: { label: "Colour", of: coloursOf },
  material: { label: "Material", of: (p: Piece) => (p.material ? [p.material] : []) },
  size: { label: "Size", of: (p: Piece) => [...new Set(p.variants.filter((v) => v.size && v.stock > 0).map((v) => v.size!))] },
  occasion: { label: "Occasion", of: (p: Piece) => p.occasions },
  for: { label: "Made for", of: (p: Piece) => (p.audience === "everyone" ? [] : [p.audience]) },
} as const;
export type ListKey = keyof typeof lists;
export const listKeys = Object.keys(lists) as ListKey[];
export const valueName = (key: ListKey, value: string) => (key === "for" ? audiences[value as keyof typeof audiences] ?? value : value);

export type Filters = Partial<Record<ListKey, string[]>> & { q: string; type: string; min?: number; max?: number; rating?: number; stock: boolean; offer: boolean; sort: SortKey; page: number };
const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
const whole = (v: string, max: number) => (/^\d+$/.test(v) && Number(v) <= max ? Number(v) : undefined);

/** Reads the address. Anything that makes no sense is ignored. */
export function parse(params: Params): Filters {
  const q = one(params.q).slice(0, 80), sort = one(params.sort) as SortKey;
  const f: Filters = { q, type: one(params.type), min: whole(one(params.min), 1e7), max: whole(one(params.max), 1e7), rating: whole(one(params.rating), 5) || undefined, stock: one(params.stock) === "1", offer: one(params.offer) === "1", sort: Object.hasOwn(sorts, sort) && (sort !== "match" || q) ? sort : q ? "match" : "featured", page: Math.max(1, whole(one(params.page), 1000) ?? 1) };
  for (const k of listKeys) { const v = [...new Set([params[k] ?? []].flat())].filter(Boolean).slice(0, 30); if (v.length) f[k] = v; }
  return f;
}
export function toAddress(f: Filters) {
  const s = new URLSearchParams();
  if (f.q) s.set("q", f.q);
  if (f.type) s.set("type", f.type);
  for (const k of listKeys) for (const v of f[k] ?? []) s.append(k, v);
  for (const k of ["min", "max", "rating"] as const) if (f[k] !== undefined) s.set(k, String(f[k]));
  if (f.stock) s.set("stock", "1");
  if (f.offer) s.set("offer", "1");
  if (f.sort !== (f.q ? "match" : "featured")) s.set("sort", f.sort);
  if (f.page > 1) s.set("page", String(f.page));
  return s.size ? `/shop?${s}` : "/shop";
}
export const cleared = (f: Filters): Filters => ({ q: f.q, type: f.type, stock: false, offer: false, sort: f.sort, page: 1 });
export const countOn = (f: Filters) => listKeys.reduce((n, k) => n + (f[k]?.length ?? 0), 0) + Number(f.min !== undefined) + Number(f.max !== undefined) + Number(!!f.rating) + Number(f.stock) + Number(f.offer);

const inPrice = (p: Piece, f: Filters) => { const prices = p.variants.length ? p.variants.map((v) => v.price) : [p.price]; return prices.some((n) => n >= (f.min ?? 0) && n <= (f.max ?? Infinity)); };
const order: Partial<Record<SortKey, (a: Piece, b: Piece) => number>> = {
  new: (a, b) => b.created.localeCompare(a.created), popular: (a, b) => b.popularity - a.popularity, low: (a, b) => priceFrom(a) - priceFrom(b), high: (a, b) => priceFrom(b) - priceFrom(a),
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.ratings - a.ratings, offer: (a, b) => percentOff(b) - percentOff(a),
};
export type Choice = { value: string; name: string; count: number };
export type Facets = { lists: { key: ListKey; label: string; choices: Choice[] }[]; rated: boolean; offers: boolean; soldOut: boolean; low: number; high: number };

/** The shop page's list, and the filters worth offering for this type or search. */
export function find(pieces: Piece[], f: Filters) {
  const found = f.q ? search(pieces, f.q) : pieces, base = f.type ? found.filter((p) => p.type.slug === f.type) : found;
  const items = base.filter((p) => listKeys.every((k) => !f[k] || lists[k].of(p).some((v) => f[k]!.includes(v))) && inPrice(p, f) && (!f.rating || (p.rating ?? 0) >= f.rating) && (!f.stock || p.stock > 0) && (!f.offer || percentOff(p) > 0));
  // Newest first and so on, but a piece that can be bought always comes before one that cannot.
  const by = order[f.sort], sorted = [...items].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || (by?.(a, b) ?? 0));
  const facets: Facets = {
    lists: listKeys.map((key) => {
      const counts = new Map<string, number>((f[key] ?? []).map((v) => [v, 0]));
      for (const p of base) for (const v of lists[key].of(p)) counts.set(v, (counts.get(v) ?? 0) + 1);
      return { key, label: lists[key].label, choices: [...counts].map(([value, count]) => ({ value, name: valueName(key, value), count })).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })) };
    }).filter((l) => l.choices.length > 1 || f[l.key]),
    rated: base.some((p) => p.rating) || !!f.rating, offers: base.some((p) => percentOff(p) > 0) || f.offer, soldOut: base.some((p) => !p.stock) || f.stock,
    low: Math.floor(Math.min(...base.map(priceFrom), Infinity)), high: Math.ceil(Math.max(...base.map(priceFrom), 0)),
  };
  return { items: sorted, facets, types: typesOf(found) };
}

const shared = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length;
/** Pieces of another type that suit the same occasions and colours. */
export const goesWith = (piece: Piece, all: Piece[]) => all.filter((p) => p.type.slug !== piece.type.slug && p.stock > 0)
  .map((p) => ({ p, n: shared(p.occasions, piece.occasions) + 2 * shared(coloursOf(p), coloursOf(piece)) + Number(p.material === piece.material) }))
  .filter((x) => x.n > 0).sort((a, b) => b.n - a.n).filter((x, i, l) => l.findIndex((y) => y.p.type.slug === x.p.type.slug) === i).slice(0, 4).map((x) => x.p);
