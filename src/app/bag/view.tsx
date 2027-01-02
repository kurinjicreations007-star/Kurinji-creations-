"use client";
import Image from "next/image";
import Link from "next/link";
import { Qty } from "@/components/qty";
import { Suggest } from "@/components/suggest";
import { usePieces } from "@/components/pieces-provider";
import { rupees } from "@/data/shop";
import { deliveryWords } from "@/lib/order";
import type { Selling } from "@/lib/selling";
import { backToBag, clearUnavailable, dropLater, keepForLater, setQty, useStore } from "@/lib/store";

export function BagView({ selling }: { selling: Selling }) {
  const { ready, lines, later, orders, total, gone } = useStore();
  const pieces = usePieces(), clearGone = () => clearUnavailable(pieces);
  if (!ready) return <p className="muted">Opening your bag…</p>;
  const notice = gone > 0 && <p className="notice" role="status">{gone === 1 ? "A piece" : `${gone} pieces`} in your bag can no longer be ordered, so we left {gone === 1 ? "it" : "them"} out. <button type="button" className="textbtn" onClick={clearGone}>OK</button></p>;
  const below = <>
    {later.length > 0 && <section className="section" aria-labelledby="later-h"><h2 id="later-h">Saved for later</h2><ul className="lines later">{later.map((l) => (
      <li key={l.slug + l.option}>
        <Link href={`/piece/${l.slug}`} className="line-pic" tabIndex={-1} aria-hidden="true"><Image src={l.piece.images[0].src} alt="" fill sizes="7rem" /></Link>
        <div><h3><Link href={`/piece/${l.slug}`}>{l.piece.name}</Link></h3>{l.choice && <p className="muted">{l.choice}</p>}<p className="price">{rupees(l.price)}</p>
          <div className="line-tools"><button type="button" className="textbtn" onClick={() => backToBag(l)} aria-label={`Move ${l.piece.name} to bag`}>Move to bag</button><button type="button" className="textbtn" onClick={() => dropLater(l)} aria-label={`Remove ${l.piece.name}`}>Remove</button></div></div>
      </li>
    ))}</ul></section>}
    {orders.length > 0 && <section className="section" aria-labelledby="orders-h"><h2 id="orders-h">Orders from this device</h2><ul>{orders.map((o) => <li key={o.id}><Link className="textbtn" href={`/order/${o.id}?token=${o.token}`}>Order {o.number}</Link></li>)}</ul></section>}
  </>;
  // Samples are never sold online, so a bag with one in it goes to WhatsApp.
  const online = selling.orders && !lines.some((l) => l.piece.sample), short = selling.freeAbove !== null ? selling.freeAbove - total : 0;
  if (!lines.length) return <>{notice}<p className="lead">Your bag is empty.</p><Link className="btn" href="/shop">Shop all pieces</Link>{below}{!later.length && <Suggest />}</>;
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
            <div className="line-tools"><Qty max={l.stock} value={l.qty} name={l.piece.name} onChange={(n) => setQty(l, n)} /><button type="button" className="textbtn" onClick={() => setQty(l, 0)} aria-label={`Remove ${l.piece.name}`}>Remove</button><button type="button" className="textbtn" onClick={() => keepForLater(l)} aria-label={`Save ${l.piece.name} for later`}>Save for later</button></div>
          </div>
        </li>
      ))}</ul>
      <aside className="sum" aria-label="Order total">
        <div className="pay"><p className="sum-row"><span>Total for pieces</span><strong>{rupees(total)}</strong></p><Link className="btn" href="/checkout">Check out</Link></div>
        <p className="muted">{!online ? "We confirm the delivery charge before you pay." : selling.zones && !(selling.freeAbove !== null && short <= 0) ? `${deliveryWords(selling)} You see it before you order.` : !selling.delivery ? "Delivery is free." : selling.freeAbove !== null && short <= 0 ? "Your delivery is free." : `Delivery is ${rupees(selling.delivery)}.${short > 0 ? ` Add ${rupees(short)} more for free delivery.` : ""}`}</p>
      </aside>
    </div>{below}</>
  );
}
