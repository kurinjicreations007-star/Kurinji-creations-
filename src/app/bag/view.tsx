"use client";
import Image from "next/image";
import Link from "next/link";
import { Qty } from "@/components/qty";
import { usePieces } from "@/components/pieces-provider";
import { rupees } from "@/data/shop";
import { clearUnavailable, setQty, useStore } from "@/lib/store";

export function BagView() {
  const { ready, lines, total, gone } = useStore();
  const pieces = usePieces(), clearGone = () => clearUnavailable(pieces);
  if (!ready) return <p className="muted">Opening your bag…</p>;
  const notice = gone > 0 && <p className="notice" role="status">{gone === 1 ? "A piece" : `${gone} pieces`} in your bag can no longer be ordered, so we left {gone === 1 ? "it" : "them"} out. <button type="button" className="textbtn" onClick={clearGone}>OK</button></p>;
  if (!lines.length) return <>{notice}<p className="lead">Your bag is empty.</p><Link className="btn" href="/shop">Shop all pieces</Link></>;
  return (
    <>{notice}<div className="two">
      <ul className="lines">{lines.map((l) => (
        <li key={l.slug + l.option}>
          <Link href={`/piece/${l.slug}`} className="line-pic" tabIndex={-1} aria-hidden="true"><Image src={l.piece.images[0].src} alt="" fill sizes="7rem" /></Link>
          <div>
            <h2><Link href={`/piece/${l.slug}`}>{l.piece.name}</Link></h2>
            {l.choice && <p className="muted">{l.choice}</p>}
            <p className="price">{rupees(l.price * l.qty)}</p>
            {l.qty >= l.stock && l.stock <= l.piece.low && <p className="muted">Only {l.stock} left</p>}
            <div className="line-tools"><Qty max={l.stock} value={l.qty} name={l.piece.name} onChange={(n) => setQty(l, n)} /><button type="button" className="textbtn" onClick={() => setQty(l, 0)} aria-label={`Remove ${l.piece.name}`}>Remove</button></div>
          </div>
        </li>
      ))}</ul>
      <aside className="sum" aria-label="Order total">
        <p className="sum-row"><span>Total for pieces</span><strong>{rupees(total)}</strong></p>
        <p className="muted">We confirm the delivery charge before you pay.</p>
        <Link className="btn" href="/checkout">Enter delivery address</Link>
      </aside>
    </div></>
  );
}
