"use client";
import Image from "next/image";
import Link from "next/link";
import { Qty } from "@/components/qty";
import { rupees } from "@/data/shop";
import { setQty, useStore } from "@/lib/store";

export function BagView() {
  const { ready, lines, total } = useStore();
  if (!ready) return <p className="muted">Opening your bag…</p>;
  if (!lines.length) return <><p className="lead">Your bag is empty.</p><Link className="btn" href="/shop">Shop all pieces</Link></>;
  return (
    <div className="two">
      <ul className="lines">{lines.map((l) => (
        <li key={l.slug + l.option}>
          <Link href={`/piece/${l.slug}`} className="line-pic" tabIndex={-1} aria-hidden="true"><Image src={`/pieces/${l.piece.images[0].file}`} alt="" fill sizes="7rem" /></Link>
          <div>
            <h2><Link href={`/piece/${l.slug}`}>{l.piece.name}</Link></h2>
            {l.option && <p className="muted">{l.piece.options?.label}: {l.option}</p>}
            <p className="price">{rupees(l.piece.price * l.qty)}</p>
            <div className="line-tools"><Qty value={l.qty} name={l.piece.name} onChange={(n) => setQty(l, n)} /><button type="button" className="textbtn" onClick={() => setQty(l, 0)} aria-label={`Remove ${l.piece.name}`}>Remove</button></div>
          </div>
        </li>
      ))}</ul>
      <aside className="sum" aria-label="Order total">
        <p className="sum-row"><span>Total for pieces</span><strong>{rupees(total)}</strong></p>
        <p className="muted">We confirm the delivery charge before you pay.</p>
        <Link className="btn" href="/checkout">Enter delivery address</Link>
      </aside>
    </div>
  );
}
