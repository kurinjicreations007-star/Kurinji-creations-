"use client";
import { PieceCard } from "./piece-card";
import { usePieces } from "./pieces-provider";

/** The first pieces of the shop, for a page that would otherwise be empty. */
export function Suggest() {
  const list = usePieces().filter((p) => p.stock > 0).slice(0, 4);
  return list.length > 0 && <section className="section" aria-labelledby="like-h"><h2 id="like-h">You may like</h2><div className="grid">{list.map((p) => <PieceCard key={p.slug} piece={p} />)}</div></section>;
}
