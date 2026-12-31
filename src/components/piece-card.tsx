import Image from "next/image";
import Link from "next/link";
import { rupees, type Piece } from "@/data/shop";
import { SaveButton } from "./save-button";

export function PieceCard({ piece, sizes = "(min-width: 60rem) 24vw, 46vw", eager = false }: { piece: Piece; sizes?: string; eager?: boolean }) {
  const [main, second] = piece.images;
  return (
    <article className="card">
      <div className="card-pic">
        <Image src={`/pieces/${main.file}`} alt={main.alt} fill sizes={sizes} quality={88} priority={eager} />
        {second && <Image className="card-second" src={`/pieces/${second.file}`} alt="" fill sizes={sizes} quality={88} />}
        <SaveButton slug={piece.slug} name={piece.name} />
      </div>
      <h3><Link href={`/piece/${piece.slug}`}>{piece.name}</Link></h3>
      <p className="price">{rupees(piece.price)}{piece.soldOut && <span className="muted"> Sold out</span>}</p>
    </article>
  );
}
