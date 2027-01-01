import { cache } from "react";
import { typeName, type Picture, type Piece } from "@/data/shop";
import { supabaseKey, supabaseUrl } from "./supabase";

export const piecesTag = "pieces";

/** One product as the database function shop_catalogue() returns it. Prices are in paise. */
type Item = {
  id: string; slug: string; name: string; summary: string | null; description: string | null; price: number; mrp: number; stock: number; low: number;
  category: string | null; category_name: string | null; category_order: number | null;
  colour: string | null; material: string | null; size: string | null; dimensions: string | null; weight: number | null; care: string | null; warranty: string | null; specs: Record<string, string>;
  audience: string; occasions: string[]; tags: string[]; video: string | null; size_label: string | null;
  rating: number | null; ratings: number; popularity: number; sold: number; created: string; sample: boolean; returns: number; seo_title: string | null; seo_description: string | null; images: Picture[];
  variants: { id: string; colour: string | null; size: string | null; price: number; stock: number }[];
};
const toPiece = (r: Item): Piece => ({
  id: r.id, slug: r.slug, name: r.name, summary: r.summary ?? "", details: (r.description ?? "").split("\n").map((l) => l.trim()).filter(Boolean),
  type: { slug: r.category ?? "other", name: r.category ? typeName(r.category, r.category_name ?? "") : "Other pieces", order: r.category_order ?? 999 },
  price: r.price / 100, mrp: r.mrp > r.price ? r.mrp / 100 : undefined, stock: r.stock, low: r.low, images: r.images.filter((im, i, l) => l.findIndex((x) => x.src === im.src) === i),
  variants: r.variants.map((v) => ({ id: v.id, colour: v.colour ?? undefined, size: v.size ?? undefined, price: v.price / 100, stock: v.stock })), sizeLabel: r.size_label ?? "Size",
  colour: r.colour ?? undefined, material: r.material ?? undefined, audience: r.audience, occasions: r.occasions, tags: r.tags,
  facts: ([["Colour", r.colour], ["Material", r.material], ["Size", r.size], ["Measurements", r.dimensions], ["Weight", r.weight ? `${r.weight} g` : null], ["Warranty", r.warranty], ["Care", r.care], ...Object.entries(r.specs)] as [string, string | null][]).filter((f): f is [string, string] => !!f[1]),
  video: /(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/.exec(r.video ?? "")?.[1],
  rating: r.rating ?? undefined, ratings: r.ratings, popularity: r.popularity, sold: r.sold, created: r.created, sample: r.sample, returnDays: r.returns, seoTitle: r.seo_title ?? undefined, seoDescription: r.seo_description ?? undefined,
});

const read = async <T,>(path: string): Promise<T> => {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: { apikey: supabaseKey }, next: { tags: [piecesTag], revalidate: 300 } });
  if (!res.ok) throw new Error(`The shop could not be read (${res.status}).`);
  return res.json();
};
/** Pieces on show, in shop order. Kept for five minutes, and refreshed at once when an admin saves.
 *  If the database cannot be reached this throws, so visitors keep getting the last good page. */
export const getPieces = cache(async () => (await read<Item[]>("rpc/shop_catalogue")).map(toPiece));
export const getPiece = async (slug: string) => (await getPieces()).find((p) => p.slug === slug);

export type Review = { id: string; author: string; rating: number; title: string | null; body: string | null; photos: string[]; seller_reply: string | null; created_at: string };
export type Question = { id: string; question: string; answer: string };
export const getReviews = (id: string) => read<Review[]>(`product_reviews?select=id,author,rating,title,body,photos,seller_reply,created_at&product_id=eq.${id}&status=eq.published&order=helpful_count.desc,created_at.desc&limit=50`);
export const getQuestions = (id: string) => read<Question[]>(`product_questions?select=id,question,answer&product_id=eq.${id}&answer=not.is.null&is_hidden=is.false&order=answered_at.desc&limit=20`);
