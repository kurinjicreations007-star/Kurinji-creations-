"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Piece } from "@/data/shop";
import { putInBag } from "./bag-drawer";
import { BuyBox } from "./buy-box";
import { Close } from "./icons";
import { usePieces } from "./pieces-provider";

const event = "kurinji-choose";

/** Adds a piece from a list. One that comes in several colours or sizes opens the sheet below first. */
export function QuickAdd({ slug, name }: { slug: string; name: string }) {
  const pieces = usePieces();
  const add = () => { const p = pieces.find((x) => x.slug === slug); if (!p) return; if (p.variants.length > 1) window.dispatchEvent(new CustomEvent(event, { detail: slug })); else putInBag(p, p.variants[0], 1); };
  return <button type="button" className="btn btn-line quick" aria-label={`Add to bag, ${name}`} onClick={add}>Add to bag</button>;
}

/** Asks for the colour and size. It is on every page once. */
export function ChooseSheet() {
  const pieces = usePieces(), path = usePathname(), box = useRef<HTMLDialogElement>(null), [piece, setPiece] = useState<Piece>(), close = () => box.current?.close();
  useEffect(() => { const open = (e: Event) => { const p = pieces.find((x) => x.slug === (e as CustomEvent<string>).detail); if (p) { setPiece(p); box.current?.showModal(); } }; window.addEventListener(event, open); return () => window.removeEventListener(event, open); }, [pieces]);
  useEffect(() => box.current?.close(), [path]);
  return (
    <dialog ref={box} className="sheet" aria-labelledby="sheet-h" onClose={() => setPiece(undefined)} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      {piece && <div className="sheet-in">
        <div className="sheet-head"><span className="hit-pic"><Image src={piece.images[0].src} alt="" fill sizes="5rem" /></span><div><h2 id="sheet-h">{piece.name}</h2><Link className="small" href={`/piece/${piece.slug}`}>See all details</Link></div><button type="button" className="tool" aria-label="Close" onClick={close}><Close /></button></div>
        <BuyBox key={piece.slug} piece={piece} email={false} done={close} />
      </div>}
    </dialog>
  );
}
