"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { rupees, type Piece, type Variant } from "@/data/shop";
import { goesWith } from "@/lib/filter";
import { addToBag, setQty, useStore } from "@/lib/store";
import { track } from "@/lib/track";
import { countVisit } from "@/lib/visits";
import { Close, Tick } from "./icons";
import { usePieces } from "./pieces-provider";
import { Price } from "./price";
import { Qty } from "./qty";

const name = "kurinji-bag";
export const openBag = () => window.dispatchEvent(new Event(name));
/** Every "Add to bag" button ends here. */
export const putInBag = (piece: Piece, v: Variant | undefined, qty: number) => { addToBag(piece.slug, v?.id, qty); openBag(); countVisit("bag"); track("bag", [{ id: v?.id ?? piece.id, name: piece.name, price: v?.price ?? piece.price, quantity: qty, type: piece.type.name }]); };

export function BagDrawer() {
  const box = useRef<HTMLDialogElement>(null), { lines, total } = useStore(), all = usePieces(), last = lines.at(-1)?.piece, close = () => box.current?.close();
  const more = last && lines.length < 4 ? goesWith(last, all).filter((p) => !lines.some((l) => l.slug === p.slug)).slice(0, 3) : [];
  useEffect(() => { const open = () => { if (!box.current?.open) box.current?.showModal(); }; window.addEventListener(name, open); return () => window.removeEventListener(name, open); }, []);
  return (
    <dialog ref={box} className="drawer" aria-labelledby="drawer-h" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="drawer-in">
        <div className="drawer-head"><h2 id="drawer-h">{lines.length ? <><Tick />Added to bag</> : "Your bag is empty"}</h2><button type="button" className="tool" aria-label="Close bag" onClick={close}><Close /></button></div>
        <ul className="lines">{lines.map((l) => (
          <li key={l.slug + l.option}>
            <span className="line-pic"><Image src={l.piece.images[0].src} alt="" fill sizes="5rem" /></span>
            <div><h3>{l.piece.name}</h3>{l.choice && <p className="muted">{l.choice}</p>}<p className="price">{rupees(l.price * l.qty)}</p>
              <div className="line-tools"><Qty max={l.stock} value={l.qty} name={l.piece.name} onChange={(n) => setQty(l, n)} /><button type="button" className="textbtn" onClick={() => setQty(l, 0)} aria-label={`Remove ${l.piece.name}`}>Remove</button></div></div>
          </li>
        ))}</ul>
        {more.length > 0 && <section className="drawer-more" aria-labelledby="more-h"><h3 id="more-h">Goes well with it</h3><ul>{more.map((p) => <li key={p.slug}><Link href={`/piece/${p.slug}`} onClick={close}><span className="hit-pic"><Image src={p.images[0].src} alt="" fill sizes="7rem" /></span><span>{p.name}</span><Price piece={p} /></Link></li>)}</ul></section>}
        <div className="drawer-foot">
          {lines.length > 0 && <><p className="sum-row"><span>Total for pieces</span><strong>{rupees(total)}</strong></p><Link className="btn" href="/checkout" onClick={close}>Check out</Link><Link className="btn btn-line" href="/bag" onClick={close}>View bag</Link></>}
          <button type="button" className="textbtn" onClick={close}>Keep looking</button>
        </div>
      </div>
    </dialog>
  );
}
