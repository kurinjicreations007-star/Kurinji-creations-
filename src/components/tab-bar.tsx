"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import { Bag, Heart, Search, Shop } from "./icons";
import { openSearch } from "./search-box";

/** The menu at the bottom of a phone, within reach of a thumb. Wide screens have the same things in the header. */
export function TabBar() {
  const path = usePathname(), { count, savedPieces } = useStore(), here = (href: string) => (path === href ? "page" : undefined);
  if (path.startsWith("/admin")) return null;
  return (
    <nav className="bar" aria-label="Quick links">
      <Link href="/shop" aria-current={here("/shop")}><Shop />Shop</Link>
      <button type="button" onClick={openSearch}><Search />Search</button>
      <Link href="/saved" aria-current={here("/saved")} aria-label={`Saved pieces, ${savedPieces.length}`}><Heart />Saved{savedPieces.length > 0 && <span key={savedPieces.length} className="count">{savedPieces.length}</span>}</Link>
      <Link href="/bag" aria-current={here("/bag")} aria-label={`Bag, ${count} ${count === 1 ? "piece" : "pieces"}`}><Bag />Bag{count > 0 && <span key={count} className="count">{count}</span>}</Link>
    </nav>
  );
}
