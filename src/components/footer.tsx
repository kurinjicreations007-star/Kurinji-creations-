import Image from "next/image";
import Link from "next/link";
import { shop, typesOf, whatsappLink } from "@/data/shop";
import { getPieces } from "@/lib/pieces";
import { Strand } from "./strand";

export async function Footer() {
  return (
    <footer className="foot">
      <Strand />
      <div className="wrap foot-grid">
        <Image src="/brand/logo.webp" alt="Kurinji Creations, handcrafted jewellery" width={765} height={870} className="foot-logo" />
        <nav aria-label="Shop by type">
          <h2>Shop</h2>
          <ul>{typesOf(await getPieces()).map((c) => <li key={c.slug}><Link href={`/shop?type=${c.slug}`}>{c.name}</Link></li>)}</ul>
        </nav>
        <nav aria-label="Help and contact">
          <h2>Talk to us</h2>
          <ul>
            <li><a href={whatsappLink("Hello Kurinji Creations, I have a question.")} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>
            <li><a href={shop.instagram} target="_blank" rel="noopener noreferrer">Instagram</a></li>
            <li><Link href="/account">Your account and orders</Link></li>
            <li><Link href="/made-to-order">Made to order</Link></li>
            <li><Link href="/help">Ordering, sizes and care</Link></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
