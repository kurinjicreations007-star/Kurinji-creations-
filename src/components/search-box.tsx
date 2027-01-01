"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { typesOf } from "@/data/shop";
import { search } from "@/lib/search";
import { forgetSearches, rememberSearch, useStore } from "@/lib/store";
import { track } from "@/lib/track";
import { Close, Search } from "./icons";
import { usePieces } from "./pieces-provider";
import { Price } from "./price";

const event = "kurinji-search";
export const openSearch = () => window.dispatchEvent(new Event(event));
const address = (q: string) => `/shop?${new URLSearchParams({ q })}`;

export function SearchBox() {
  const pieces = usePieces(), router = useRouter(), { searches } = useStore(), box = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(""), q = useDeferredValue(text.trim());
  const found = useMemo(() => search(pieces, q), [pieces, q]);
  const close = () => box.current?.close(), keep = () => { if (q) { rememberSearch(q); track("search", [], { words: q }); } close(); };
  useEffect(() => { const open = () => { setText(""); if (!box.current?.open) box.current?.showModal(); }; window.addEventListener(event, open); return () => window.removeEventListener(event, open); }, []);
  const submit = (e: FormEvent) => { e.preventDefault(); const typed = text.trim(); if (!typed) return; rememberSearch(typed); track("search", [], { words: typed }); close(); router.push(address(typed)); };
  return (
    <>
      <button type="button" className="tool" aria-label="Search" onClick={openSearch}><Search /></button>
      <dialog ref={box} className="search" aria-label="Search the shop" onClick={(e) => { if (e.target === box.current) close(); }}>
        <div className="wrap search-in">
          <form role="search" action="/shop" onSubmit={submit}>
            <input name="q" type="search" aria-label="Search for a piece" placeholder="Try lotus, jhumka or blue ring" maxLength={80} autoComplete="off" enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }} />
            <button className="btn">Search</button>
            <button type="button" className="tool" aria-label="Close search" onClick={close}><Close /></button>
          </form>
          <p className="sr" role="status">{q && (found.length ? `${found.length} ${found.length === 1 ? "piece" : "pieces"} found` : "Nothing found")}</p>
          {!q ? (
            <div className="search-start">
              {searches.length > 0 && <div><h2>Your recent searches</h2><ul>{searches.map((s) => <li key={s}><Link href={address(s)} onClick={close}>{s}</Link></li>)}</ul><button type="button" className="textbtn" onClick={forgetSearches}>Clear recent searches</button></div>}
              <div><h2>Shop by type</h2><ul>{typesOf(pieces).map((t) => <li key={t.slug}><Link href={`/shop?type=${t.slug}`} onClick={close}>{t.name}</Link></li>)}</ul></div>
            </div>
          ) : found.length ? (
            <>
              <ul className="search-hits">{found.slice(0, 6).map((p) => (
                <li key={p.slug}><Link href={`/piece/${p.slug}`} onClick={keep}><span className="hit-pic"><Image src={p.images[0].src} alt="" fill sizes="4rem" /></span><span><span className="hit-name">{p.name}</span><Price piece={p} /></span></Link></li>
              ))}</ul>
              {found.length > 6 && <Link className="textbtn" href={address(q)} onClick={keep}>See all {found.length}</Link>}
            </>
          ) : <p>Nothing matches “{q}”. Try a shorter word, or <Link href="/made-to-order" onClick={close}>ask us to make it</Link>.</p>}
        </div>
      </dialog>
    </>
  );
}
