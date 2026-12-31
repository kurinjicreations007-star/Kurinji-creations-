import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyBox } from "@/components/buy-box";
import { Gallery } from "@/components/gallery";
import { PieceCard } from "@/components/piece-card";
import { SampleNote } from "@/components/sample-note";
import { categoryName, findPiece, pieces, rupees, whatsappLink } from "@/data/shop";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => pieces.map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = findPiece((await params).slug);
  return p ? { title: p.name, description: p.summary, openGraph: { title: p.name, description: p.summary, images: [`/pieces/${p.images[0].file}`] } } : {};
}

export default async function PiecePage({ params }: Props) {
  const piece = findPiece((await params).slug);
  if (!piece) notFound();
  const others = pieces.filter((p) => p !== piece);
  const more = [...others.filter((p) => p.category === piece.category), ...others.filter((p) => p.category !== piece.category)].slice(0, 4);
  return (
    <div className="wrap page">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/shop">Shop</Link><span aria-hidden="true">/</span><Link href={`/shop?type=${piece.category}`}>{categoryName(piece.category)}</Link></nav>
      <div className="piece">
        <Gallery images={piece.images} />
        <div className="piece-info">
          <h1>{piece.name}</h1>
          <p className="price price-big">{rupees(piece.price)}</p>
          <p className="lead">{piece.summary}</p>
          <BuyBox slug={piece.slug} name={piece.name} options={piece.options} soldOut={piece.soldOut} />
          <h2>Details</h2>
          <ul className="details">{piece.details.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="muted">You pay after we confirm your order on WhatsApp. Delivery is charged separately. <a href={whatsappLink(`Hello Kurinji Creations, I have a question about the ${piece.name}.`)} target="_blank" rel="noopener noreferrer">Ask about this piece</a></p>
          <SampleNote show={!!piece.sample} />
        </div>
      </div>
      {more.length > 0 && <section className="section" aria-labelledby="more-h"><h2 id="more-h">You may also like</h2><div className="grid">{more.map((p) => <PieceCard key={p.slug} piece={p} />)}</div></section>}
    </div>
  );
}
