import { cache } from "react";
import { columns, toPiece, type Row } from "./rows";
import { supabaseKey, supabaseUrl } from "./supabase";

export const piecesTag = "pieces";

/** Pieces on show, in shop order. Kept for five minutes, and refreshed at once when an admin saves.
 *  If the database cannot be reached this throws, so visitors keep getting the last good page. */
export const getPieces = cache(async () => {
  const res = await fetch(`${supabaseUrl}/rest/v1/shop_pieces?select=${columns}&hidden=is.false&order=position,slug`, { headers: { apikey: supabaseKey }, next: { tags: [piecesTag], revalidate: 300 } });
  if (!res.ok) throw new Error(`The product list could not be read (${res.status}).`);
  return ((await res.json()) as Row[]).map(toPiece);
});
export const getPiece = async (slug: string) => (await getPieces()).find((p) => p.slug === slug);
