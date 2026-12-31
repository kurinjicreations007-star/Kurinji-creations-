import type { Metadata } from "next";
import Link from "next/link";
import { PieceCard } from "@/components/piece-card";
import { SampleNote } from "@/components/sample-note";
import { categories, categoryName } from "@/data/shop";
import { getPieces } from "@/lib/pieces";
import { Sort } from "./sort";

type Props = { searchParams: Promise<{ type?: string | string[]; sort?: string | string[] }> };
const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: categoryName(one((await searchParams).type) ?? "") ?? "All pieces" };
}

export default async function Shop({ searchParams }: Props) {
  const q = await searchParams, sort = ["low", "high"].includes(one(q.sort) ?? "") ? one(q.sort)! : "featured";
  const name = categoryName(one(q.type) ?? ""), type = name ? one(q.type) : undefined;
  const list = (await getPieces()).filter((p) => !type || p.category === type);
  if (sort !== "featured") list.sort((a, b) => (sort === "low" ? a.price - b.price : b.price - a.price));
  const link = (t?: string) => { const s = new URLSearchParams({ ...(t && { type: t }), ...(sort !== "featured" && { sort }) }).toString(); return s ? `/shop?${s}` : "/shop"; };
  return (
    <div className="wrap page">
      <h1>{name ?? "All pieces"}</h1>
      <div className="shop-bar">
        <nav className="chips" aria-label="Type of piece">
          <Link href={link()} aria-current={!type ? "page" : undefined}>All</Link>
          {categories.map((c) => <Link key={c.slug} href={link(c.slug)} aria-current={type === c.slug ? "page" : undefined}>{c.name}</Link>)}
        </nav>
        <Sort type={type} value={sort} />
      </div>
      <h2 className="sr">{list.length} {list.length === 1 ? "piece" : "pieces"}</h2>
      {list.length ? <div className="grid">{list.map((p, i) => <PieceCard key={p.slug} piece={p} eager={i < 4} />)}</div>
        : <p>Nothing here at the moment. <Link href="/made-to-order">Ask us to make one</Link>.</p>}
      <SampleNote show={list.some((p) => p.sample)} />
    </div>
  );
}
