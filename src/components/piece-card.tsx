import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import type { Piece } from "@/data/shop";
import { Price, Rating } from "./price";
import { QuickAdd } from "./quick-add";
import { SaveButton } from "./save-button";

export function PieceCard({ piece, sizes = "(min-width: 60rem) 24vw, 46vw", eager = false, grows = false }: { piece: Piece; sizes?: string; eager?: boolean; /** Its photo grows into the one on its own page. Only where a piece is on the page once. */ grows?: boolean }) {
  const [main, second] = piece.images;
  const pic = (
    <div className="card-pic">
      <Image src={main.src} alt={main.alt} fill sizes={sizes} quality={88} priority={eager} />
      {second && <Image className="card-second" src={second.src} alt="" fill sizes={sizes} quality={88} />}
      <SaveButton slug={piece.slug} name={piece.name} />
    </div>
  );
  return (
    <article className="card">
      {grows ? <ViewTransition name={`pic-${piece.slug}`} share="grow" default="none">{pic}</ViewTransition> : pic}
      <h3><Link href={`/piece/${piece.slug}`}>{piece.name}</Link></h3>
      <Price piece={piece} />
      {piece.rating && <Rating value={piece.rating} count={piece.ratings} />}
      {piece.stock > 0 && <QuickAdd slug={piece.slug} name={piece.name} />}
    </article>
  );
}
