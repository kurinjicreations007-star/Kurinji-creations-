import type { Metadata } from "next";
import Link from "next/link";
import { shop } from "@/data/shop";
import { getDetails, getTracking } from "@/lib/contact";
import { getSelling } from "@/lib/selling";
export const metadata: Metadata = { title: "Privacy", description: "What Kurinji Creations knows about you, why, who else sees it and how to have it deleted.", alternates: { canonical: "/privacy" } };
export default async function Privacy() {
  const [s, d, t] = await Promise.all([getSelling(), getDetails(), getTracking()]), counted = [t.ga4 && "Google Analytics", t.pixel && "Meta"].filter(Boolean).join(" and ");
  const ask = d.email ? <a href={`mailto:${d.email}`}>{d.email}</a> : <>WhatsApp on +{shop.whatsapp.replace(/^(91)(\d{5})/, "$1 $2 ")}</>;
  return (
    <div className="wrap page prose">
      <h1>Privacy</h1>
      <p className="lead">{d.name} collects only what it needs to sell you jewellery and to answer you. We never sell your details.</p>
      <section><h2>What we keep, and why</h2>
        <ul>
          <li><strong>When you order{s.orders ? "" : " on WhatsApp"}:</strong> your name, mobile number, address and what you bought{s.orders ? ", and your email if you give it" : ". You send it to us in the message, and this site does not store it"}. We need it to deliver the order, give refunds and keep the tax records the law asks for.</li>
          <li><strong>When you make an account:</strong> your email or mobile number, and the addresses and pieces you save. They are there to save you typing.</li>
          <li><strong>When you ask for a return, a review or an answer:</strong> what you write. Reviews show your first name.</li>
          {s.email && <li><strong>When you ask us to tell you that a piece is back:</strong> your email address, for that one email. The request is deleted once we write, or after a year.</li>}
          <li><strong>On your own device:</strong> your bag, saved pieces and recent searches. They stay in your browser until you clear them.</li>
        </ul></section>
      <section><h2>Who else sees it</h2>
        <ul>
          <li>The courier gets your name, address and mobile number.</li>
          {s.online && <li>Razorpay takes the payment. Your card and UPI details go only to them, never to us.</li>}
          {s.upi && <li>When you pay by UPI QR code, your UPI app and the banks handle the payment. We see the name, the UPI ID and the number of the payment.</li>}
          {s.email && <li>Resend sends our emails about your order.</li>}
          <li>WhatsApp carries the messages you exchange with us there.{s.whatsapp && " We send order news there only if you tick the box at checkout."}</li>
          <li>Vercel runs this website and Supabase its database. Both work mainly from computers in Ireland.</li>
        </ul>
        <p>They may use your details only for that work. We also give details to the authorities if the law requires it.</p></section>
      <section id="statistics"><h2>Counting visits</h2>
        <p>We count visits as plain daily totals, without any record of who came. If a page breaks, we note which page and what went wrong, not who was looking.</p>
        {counted && <p>If you allow it, {counted} also {t.ga4 && t.pixel ? "see" : "sees"} which pages and pieces you look at, what you search for, and what you add or buy, and {t.ga4 && t.pixel ? "set" : "sets"} cookies to recognise your browser. {t.pixel && "Meta can use this to show you our advertisements. "}They do not get your name, address or order link from us. You can change your mind at any time with “Visitor statistics” at the bottom of every page.</p>}</section>
      <section><h2>How long we keep it</h2><p>We keep orders and invoices for as long as tax law requires. We keep an account until you delete it. Records of the messages we sent and of problems with the site are deleted after 90 days.</p></section>
      <section><h2>Your rights</h2>
        <p>You can ask what we know about you, have it corrected or deleted, and take back a permission you gave. You can delete your account yourself on <Link href="/account">the account page</Link>. For anything else, write to us: {ask}.</p>
        <p>If you are not happy with our answer, {d.officer ? <>write to our <Link href="/contact#complaints">grievance officer</Link>. You can also</> : "you can"} complain to the Data Protection Board of India.</p></section>
      <section><h2>Children</h2><p>This shop is for adults. If you are under 18, ask a parent to order for you.</p></section>
    </div>
  );
}
