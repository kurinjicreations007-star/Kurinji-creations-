import type { Metadata } from "next";
import Link from "next/link";
import { shop, whatsappLink } from "@/data/shop";
import { getDetails } from "@/lib/contact";
export const metadata: Metadata = { title: "Contact", description: "How to reach Kurinji Creations, and who answers a complaint.", alternates: { canonical: "/contact" } };
export default async function ContactPage() {
  const d = await getDetails();
  return (
    <div className="wrap page prose">
      <h1>Contact</h1>
      <section><h2>Write to us</h2>
        <dl className="facts">
          <div><dt>WhatsApp</dt><dd><a href={whatsappLink("Hello Kurinji Creations, I have a question.")} target="_blank" rel="noopener noreferrer">+{shop.whatsapp.replace(/^(91)(\d{5})/, "$1 $2 ")}</a></dd></div>
          {d.email && <div><dt>Email</dt><dd><a href={`mailto:${d.email}`}>{d.email}</a></dd></div>}
          {d.phone && <div><dt>Phone</dt><dd><a href={`tel:${d.phone.replace(/[^\d+]/g, "")}`}>{d.phone}</a></dd></div>}
          {d.hours && <div><dt>Hours</dt><dd>{d.hours}</dd></div>}
          <div><dt>Instagram</dt><dd><a href={shop.instagram} target="_blank" rel="noopener noreferrer">kurinji_creations_</a></dd></div>
        </dl><p><a className="btn" href={whatsappLink("Hello Kurinji Creations, I have a question.")} target="_blank" rel="noopener noreferrer">Ask us on WhatsApp</a></p></section>
      <section id="seller"><h2>Who sells to you</h2><p>{d.name}{d.address && <>, {[d.address.replace(/\s*\n\s*/g, ", "), d.address.includes(d.state) ? "" : d.state].filter(Boolean).join(", ")}</>}{d.gstin && <>. GSTIN {d.gstin}</>}</p></section>
      <section id="complaints"><h2>Complaints</h2>
        <p>Tell us first, with your order number, and we will try to put it right.</p>
        {d.officer && <><p>If that does not help, write to our grievance officer. They confirm your complaint within 48 hours and settle it within one month.</p><p>{d.officer}{d.officer_title && `, ${d.officer_title}`}<br />{d.officer_contact || d.email}</p></>}
        <p>You can also call the National Consumer Helpline on <a href="tel:1915">1915</a>.</p></section>
      <p>See also <Link href="/shipping">delivery</Link>, <Link href="/returns">returns and refunds</Link>, <Link href="/terms">terms</Link> and <Link href="/privacy">privacy</Link>.</p>
    </div>
  );
}
