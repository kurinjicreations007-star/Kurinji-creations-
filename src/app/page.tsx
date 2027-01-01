import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PieceCard } from "@/components/piece-card";
import { SampleNote } from "@/components/sample-note";
import { Strand } from "@/components/strand";
import { Price } from "@/components/price";
import { occasions, shop, typesOf, type Piece } from "@/data/shop";
import { getDetails } from "@/lib/contact";
import { getBanners, getHomeText } from "@/lib/home";
import { getPieces } from "@/lib/pieces";
import { getSelling } from "@/lib/selling";

const metal = (d: string) => <><path className="m1" d={d} /><path className="m2" d={d} /><path className="m3" d={d} /></>;

const Row = ({ id, title, list, all }: { id: string; title: string; list: Piece[]; all: string }) => list.length > 1 && (
  <section className="wrap section" aria-labelledby={id}>
    <div className="section-head"><h2 id={id}>{title}</h2><Link href={all}>See all<span className="sr"> in {title.toLowerCase()}</span></Link></div>
    <div className="grid">{list.slice(0, 4).map((p) => <PieceCard key={p.slug} piece={p} />)}</div>
  </section>
);

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [pieces, selling, text, banners, d] = await Promise.all([getPieces(), getSelling(), getHomeText(), getBanners(), getDetails()]);
  const [first, ...rest] = pieces, month = Date.now() - 45 * 864e5;
  const fresh = rest.filter((p) => !p.sample && Date.parse(p.created) > month).sort((a, b) => b.created.localeCompare(a.created)), best = pieces.filter((p) => p.sold > 0).sort((a, b) => b.sold - a.sold);
  const suits = occasions.filter((o) => pieces.some((p) => p.occasions.includes(o)));
  return (
    <>
      <JsonLd data={{ "@type": "OnlineStore", name: shop.name, url: shop.url, logo: `${shop.url}/brand/logo.webp`, sameAs: [shop.instagram], contactPoint: { "@type": "ContactPoint", contactType: "customer service", telephone: `+${shop.whatsapp}`, ...(d.email && { email: d.email }) } }} />
      <section className="hero">
        <div className="hero-stage">
          <svg className="thread thread-blue" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">{metal("M0 150C180 200 330 22 600 22")}{metal("M0 96C200 180 380 22 600 22")}</svg>
          <svg className="thread thread-silver" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">{metal("M600 150C420 200 270 22 0 22")}{metal("M600 96C400 180 220 22 0 22")}</svg>
          <Image src="/brand/logo.webp" alt="Kurinji Creations, handcrafted jewellery" width={765} height={870} className="hero-logo" priority fetchPriority="high" sizes="(min-width: 60rem) 30rem, 80vw" />
        </div>
        <div className="wrap hero-text">
          <h1>{text.headline || "Jewellery in sapphire blue and silver"}</h1>
          {text.text && <p>{text.text}</p>}
          <Link className="btn" href="/shop">Shop all pieces</Link>
        </div>
      </section>

      {banners.length > 0 && <div className={banners.length > 1 ? "wrap banners many" : "wrap banners"}>{banners.map((b) => (
        <section key={b.id} aria-labelledby={`b-${b.id}`}>
          <Image src={b.image_url} alt="" fill sizes="(min-width: 60rem) 84rem, 100vw" />
          <div><h2 id={`b-${b.id}`}>{b.title}</h2>{b.body && <p>{b.body}</p>}<Link className="btn" href={b.link}>{b.button}</Link></div>
        </section>
      ))}</div>}

      {first && (
        <section className="wrap feature" aria-labelledby="feature-h">
          <div className="feature-pic"><Image src={(first.images[1] ?? first.images[0]).src} alt={(first.images[1] ?? first.images[0]).alt} fill sizes="(min-width: 60rem) 55vw, 100vw" quality={88} /></div>
          <div className="feature-text">
            <h2 id="feature-h">{first.name}</h2>
            <p>{first.summary}</p>
            <Price piece={first} />
            <Link className="btn" href={`/piece/${first.slug}`}>See the {first.name.toLowerCase()}</Link>
          </div>
        </section>
      )}

      <Row id="new-h" title="New in" list={fresh} all="/shop?sort=new" />
      <Row id="best-h" title="Most bought" list={best} all="/shop?sort=popular" />

      {rest.length > 0 && <section className="wrap section" aria-labelledby="more-h">
        <div className="section-head"><h2 id="more-h">More pieces</h2><Link href="/shop">See all {pieces.length}</Link></div>
        <div className="grid">{rest.slice(0, 8).map((p) => <PieceCard key={p.slug} piece={p} />)}</div>
        <SampleNote show={pieces.some((p) => p.sample)} />
      </section>}

      <Strand />
      <section className="wrap section types" aria-labelledby="types-h">
        <h2 id="types-h">Shop by type</h2>
        <ul>
          {typesOf(pieces).map((c) => {
            const pic = pieces.find((p) => p.type.slug === c.slug)?.images[0];
            return <li key={c.slug}><Link href={`/shop?type=${c.slug}`}>{pic && <span className="type-pic"><Image src={pic.src} alt="" fill sizes="6rem" /></span>}<span>{c.name}</span></Link></li>;
          })}
        </ul>
        {suits.length > 0 && <p className="suits">Or choose for {suits.map((o, i) => <span key={o}>{i > 0 && (i === suits.length - 1 ? " or " : ", ")}<Link href={`/shop?occasion=${o}`}>{{ Everyday: "every day", Festive: "a festival", Wedding: "a wedding", Gift: "a gift" }[o]}</Link></span>)}.</p>}
      </section>

      <Strand />
      <section className="wrap section split" aria-labelledby="how-h">
        <div>
          <h2 id="how-h">How ordering works</h2>
          <ol className="steps">
            <li><h3>Fill your bag</h3><p>Choose your pieces and sizes, then add your delivery address.</p></li>
            {selling.orders ? <>
              <li><h3>Choose how to pay</h3><p>{selling.online ? `Pay by UPI, card or net banking${selling.cod ? ", or in cash when it arrives" : ""}.` : "Pay in cash when the parcel arrives."} You see the full price, with delivery, before you order.</p></li>
              <li><h3>Follow your order</h3><p>Your order page shows when it is packed and sent, with the tracking number.</p></li>
            </> : <>
              <li><h3>Send it on WhatsApp</h3><p>We write the order message for you. You press send.</p></li>
              <li><h3>We confirm with you</h3><p>We reply with the delivery charge and how to pay. Nothing is charged on this site.</p></li>
            </>}
          </ol>
        </div>
        <div className="made">
          <h2>Something made for you</h2>
          <p>A colour to match a saree, a name, a set for a wedding. Tell us what you have in mind and we will tell you what we can make.</p>
          <Link className="btn btn-line" href="/made-to-order">Describe your piece</Link>
        </div>
      </section>
    </>
  );
}
