"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { occasions, typesOf } from "@/data/shop";
import { useStore } from "@/lib/store";
import { Bag, Down, Heart, Lines, Person } from "./icons";
import { usePieces } from "./pieces-provider";
import { SearchBox } from "./search-box";

const links = [["/made-to-order", "Made to order"], ["/help", "Help"]] as const;

export function Header() {
  const path = usePathname(), { count, savedPieces } = useStore(), pieces = usePieces();
  const [open, setOpen] = useState(false), menu = useRef<HTMLDivElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const here = (href: string) => (path === href ? "page" : undefined), close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!menu.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); toggle.current?.focus(); } };
    document.addEventListener("pointerdown", away); document.addEventListener("focusin", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <header className="head">
      <div className="wrap head-row">
        <Link href="/shop" className="brand" aria-label="Kurinji Creations, all pieces">
          <Image src="/brand/emblem.webp" alt="" width={459} height={300} sizes="6rem" className="brand-emblem" loading="eager" />
          <Image src="/brand/wordmark.webp" alt="" width={555} height={200} sizes="12rem" className="brand-word" loading="eager" />
        </Link>
        <nav className="head-nav" aria-label="Main">
          <div className="has-menu" ref={menu}>
            <Link className="on-wide" href="/shop" aria-current={here("/shop")} onClick={close}>Shop</Link>
            <button ref={toggle} type="button" aria-label="Menu" aria-expanded={open} aria-controls="shop-menu" onClick={() => setOpen(!open)}><Lines /><Down /></button>
            <div id="shop-menu" className="menu" hidden={!open}>
              <div className="wrap">
                <div><h2>By type</h2><ul>{typesOf(pieces).map((t) => <li key={t.slug}><Link href={`/shop?type=${t.slug}`} onClick={close}>{t.name}</Link></li>)}</ul></div>
                <div><h2>By occasion</h2><ul>{occasions.filter((o) => pieces.some((p) => p.occasions.includes(o))).map((o) => <li key={o}><Link href={`/shop?occasion=${o}`} onClick={close}>{o}</Link></li>)}</ul></div>
                <div className="menu-more"><h2>More</h2><ul>{[...links, ["/contact", "Contact"]].map(([href, label]) => <li key={href}><Link href={href} onClick={close}>{label}</Link></li>)}</ul></div>
              </div>
            </div>
          </div>
          {links.map(([href, label]) => <Link className="on-wide" key={href} href={href} aria-current={here(href)}>{label}</Link>)}
        </nav>
        <div className="head-tools">
          <SearchBox />
          <Link href="/account" aria-current={here("/account")} aria-label="Your account"><Person /></Link>
          <Link className="on-wide" href="/saved" aria-current={here("/saved")} aria-label={`Saved pieces, ${savedPieces.length}`}><Heart />{savedPieces.length > 0 && <span key={savedPieces.length} className="count">{savedPieces.length}</span>}</Link>
          <Link className="on-wide" href="/bag" aria-current={here("/bag")} aria-label={`Bag, ${count} ${count === 1 ? "piece" : "pieces"}`}><Bag />{count > 0 && <span key={count} className="count">{count}</span>}</Link>
        </div>
      </div>
    </header>
  );
}
