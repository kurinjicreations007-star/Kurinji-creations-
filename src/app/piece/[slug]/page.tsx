import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AskQuestion } from "@/components/ask-question";
import { BuyBox } from "@/components/buy-box";
import { Gallery } from "@/components/gallery";
import { PieceCard } from "@/components/piece-card";
import { PinCheck } from "@/components/pin-check";
import { Rating } from "@/components/price";
import { SampleNote } from "@/components/sample-note";
import { Seen } from "@/components/seen";
import { Share } from "@/components/share";
import { whatsappLink, type Piece } from "@/data/shop";
import { goesWith } from "@/lib/filter";
import { deliveryWords } from "@/lib/order";
import { getPiece, getPieces, getQuestions, getReviews } from "@/lib/pieces";
import { getSelling } from "@/lib/selling";

type Props = { params: Promise<{ slug: string }> };
export const generateStaticParams = async () => (await getPieces()).map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPiece((await params).slug);
  if (!p) return {};
  const title = p.seoTitle ?? p.name, description = p.seoDescription ?? p.summary;
  return { title, description, openGraph: { title, description, images: [p.images[0].src] } };
}
const Row = ({ id, title, list }: { id: string; title: string; list: Piece[] }) => list.length > 0 && <section className="section" aria-labelledby={id}><h2 id={id}>{title}</h2><div className="grid">{list.map((p) => <PieceCard key={p.slug} piece={p} />)}</div></section>;

export default async function PiecePage({ params }: Props) {
  const piece = await getPiece((await params).slug);
  if (!piece) notFound();
  const [all, reviews, questions, selling] = await Promise.all([getPieces(), getReviews(piece.id), getQuestions(piece.id), getSelling()]);
  const online = selling.orders && !piece.sample;
  return (
    <div className="wrap page">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/shop">Shop</Link><span aria-hidden="true">/</span><Link href={`/shop?type=${piece.type.slug}`}>{piece.type.name}</Link></nav>
      <div className="piece">
        <Gallery images={piece.images} />
        <div className="piece-info">
          <h1>{piece.name}</h1>
          {piece.rating && <a className="rating-link" href="#reviews"><Rating value={piece.rating} count={piece.ratings} /></a>}
          <BuyBox piece={piece} />
          {online && selling.pins && piece.stock > 0 && <PinCheck cod={selling.cod} />}
          <p className="lead">{piece.summary}</p>
          {(piece.details.length > 0 || piece.facts.length > 0) && <h2>Details</h2>}
          {piece.details.length > 1 ? <ul className="details">{piece.details.map((d) => <li key={d}>{d}</li>)}</ul> : piece.details.map((d) => <p className="details" key={d}>{d}</p>)}
          {piece.facts.length > 0 && <dl className="facts">{piece.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          <p className="muted">{online ? deliveryWords(selling) : "You pay after we confirm your order on WhatsApp. Delivery is charged separately."} <a href={whatsappLink(`Hello Kurinji Creations, I have a question about the ${piece.name}.`)} target="_blank" rel="noopener noreferrer">Ask about this piece</a></p>
          <Share name={piece.name} />
          <SampleNote show={piece.sample} />
        </div>
      </div>
      {piece.video && <section className="section" aria-labelledby="video-h"><h2 id="video-h">See it move</h2><iframe className="video" title={`Video of the ${piece.name}`} src={`https://www.youtube-nocookie.com/embed/${piece.video}`} loading="lazy" allowFullScreen /></section>}
      {reviews.length > 0 && <section className="section" id="reviews" aria-labelledby="reviews-h">
        <h2 id="reviews-h">Reviews from buyers</h2>
        <ul className="reviews">{reviews.map((r) => (
          <li key={r.id}>
            <Rating value={r.rating} />{r.title && <h3>{r.title}</h3>}{r.body && <p>{r.body}</p>}
            {r.photos.length > 0 && <div className="review-pics">{r.photos.map((src) => <Image key={src} src={src} alt={`Photo from ${r.author}`} width={120} height={150} />)}</div>}
            <p className="muted">{r.author}, bought this piece, {new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}</p>
            {r.seller_reply && <p className="reply">Our reply: {r.seller_reply}</p>}
          </li>
        ))}</ul>
      </section>}
      <section className="section" aria-labelledby="qa-h"><h2 id="qa-h">Questions and answers</h2>{questions.length > 0 && <dl className="qa">{questions.map((q) => <div key={q.id}><dt>{q.question}</dt><dd>{q.answer}</dd></div>)}</dl>}<AskQuestion id={piece.id} name={piece.name} /></section>
      <Row id="with-h" title="Goes well with" list={goesWith(piece, all)} />
      <Row id="same-h" title={`More ${piece.type.name.toLowerCase()}`} list={all.filter((p) => p.type.slug === piece.type.slug && p.slug !== piece.slug).slice(0, 4)} />
      <Seen id={piece.id} slug={piece.slug} />
    </div>
  );
}
