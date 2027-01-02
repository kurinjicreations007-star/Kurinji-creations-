import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PieceCard } from "@/components/piece-card";
import { SampleNote } from "@/components/sample-note";
import { shop, typesOf } from "@/data/shop";
import { getDetails } from "@/lib/contact";
import { find, pageSize, parse, toAddress, type Params } from "@/lib/filter";
import { getPieces } from "@/lib/pieces";
import { Controls } from "./controls";

type Props = { searchParams: Promise<Params> };
/** The filters, with a type nobody sells left out. */
async function load({ searchParams }: Props) {
  const pieces = await getPieces(), f = parse(await searchParams), type = typesOf(pieces).find((t) => t.slug === f.type);
  return { pieces, f: { ...f, type: type?.slug ?? "" }, title: f.q ? `Results for “${f.q}”` : type?.name ?? (f.occasion?.length === 1 && !type ? `${f.occasion[0]} pieces` : "All pieces") };
}
export async function generateMetadata(props: Props): Promise<Metadata> { const { f, title } = await load(props); return { title, alternates: { canonical: f.type ? `/shop?type=${f.type}` : "/shop" }, ...(f.q && { robots: { index: false } }) }; }

export default async function Shop(props: Props) {
  const [{ pieces, f, title }, d] = await Promise.all([load(props), getDetails()]), { items, facets, types } = find(pieces, f), shown = items.slice(0, f.page * pageSize);
  const link = (type: string) => toAddress({ q: f.q, type, sort: f.sort, stock: false, offer: false, page: 1 });
  return (
    <div className="wrap page shop-page">
      {title === "All pieces" && <JsonLd data={{ "@type": "OnlineStore", name: shop.name, url: shop.url, logo: `${shop.url}/brand/logo.webp`, sameAs: [shop.instagram], contactPoint: { "@type": "ContactPoint", contactType: "customer service", telephone: `+${shop.whatsapp}`, ...(d.email && { email: d.email }) } }} />}
      <h1>{title}</h1>
      {title === "All pieces" && <p className="welcome">Handcrafted jewellery for every occasion.</p>}
      <nav className="kinds" aria-label="Type of piece">
        <Link href={link("")} aria-current={!f.type ? "page" : undefined}><span><Image className="kind-logo" src="/brand/emblem.webp" alt="" width={459} height={300} sizes="4rem" loading="eager" /></span>All</Link>
        {types.map((t) => <Link key={t.slug} href={link(t.slug)} aria-current={f.type === t.slug ? "page" : undefined}><span><Image src={pieces.find((p) => p.type.slug === t.slug)!.images[0].src} alt="" fill sizes="5rem" loading="eager" /></span>{t.name}</Link>)}
      </nav>
      <Controls filters={f} facets={facets} total={items.length}>
        <h2 className="sr">Pieces</h2>
        {shown.length ? <div className="grid">{shown.map((p, i) => <PieceCard key={p.slug} piece={p} grows eager={i < 4} sizes="(min-width: 60rem) 26vw, 46vw" />)}</div>
          : <p className="lead">Nothing matches. Remove a filter, look at <Link href="/shop">all pieces</Link>, or <Link href="/made-to-order">ask us to make it</Link>.</p>}
        {items.length > shown.length && <p className="more"><Link className="btn btn-line" scroll={false} href={toAddress({ ...f, page: f.page + 1 })}>Show more pieces</Link></p>}
        <SampleNote show={shown.some((p) => p.sample)} />
      </Controls>
    </div>
  );
}
