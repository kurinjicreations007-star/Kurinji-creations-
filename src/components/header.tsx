"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import { Bag, Heart } from "./icons";

const links = [["/shop", "Shop"], ["/made-to-order", "Made to order"], ["/help", "Help"]] as const;

export function Header() {
  const path = usePathname(), { count, savedPieces } = useStore();
  const here = (href: string) => (path === href ? "page" : undefined);
  return (
    <header className="head">
      <div className="wrap head-row">
        <Link href="/" className="brand" aria-label="Kurinji Creations, home">
          <Image src="/brand/emblem.webp" alt="" width={459} height={300} className="brand-emblem" priority />
          <Image src="/brand/wordmark.webp" alt="" width={555} height={200} className="brand-word" priority />
        </Link>
        <nav className="head-nav" aria-label="Main">
          {links.map(([href, label]) => <Link key={href} href={href} aria-current={here(href)}>{label}</Link>)}
        </nav>
        <div className="head-tools">
          <Link href="/saved" aria-current={here("/saved")} aria-label={`Saved pieces, ${savedPieces.length}`}><Heart />{savedPieces.length > 0 && <span className="count">{savedPieces.length}</span>}</Link>
          <Link href="/bag" aria-current={here("/bag")} aria-label={`Bag, ${count} ${count === 1 ? "piece" : "pieces"}`}><Bag />{count > 0 && <span className="count">{count}</span>}</Link>
        </div>
      </div>
    </header>
  );
}
