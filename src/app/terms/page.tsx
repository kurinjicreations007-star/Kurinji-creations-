import type { Metadata } from "next";
import Link from "next/link";
import { getDetails } from "@/lib/contact";
import { getSelling } from "@/lib/selling";
export const metadata: Metadata = { title: "Terms", description: "The terms for buying from Kurinji Creations.", alternates: { canonical: "/terms" } };
export default async function Terms() {
  const [s, d] = await Promise.all([getSelling(), getDetails()]);
  return (
    <div className="wrap page prose">
      <h1>Terms</h1>
      <section><h2>Who you buy from</h2><p>This shop is run by {d.name}. Our details are on the <Link href="/contact">contact page</Link>. These terms apply when you buy from us here or on WhatsApp.</p></section>
      <section><h2>Prices</h2><p>Prices are in Indian rupees and include all taxes. Delivery{s.cod ? " and any cash on delivery fee are" : " is"} added, and you see the full amount before you pay. If a price on the site is plainly a mistake, we tell you and you can buy at the right price or cancel.</p></section>
      <section><h2>Your order</h2><p>{s.orders ? "An order is agreed when it is confirmed on the order page. We hold the pieces for a short time while you pay, and let them go if the payment is not finished. If you pay by UPI QR code, the order is confirmed once we have found the payment." : "You send us your order on WhatsApp. It is agreed when we confirm it and you have paid as we told you."} If we cannot supply a piece after all, we tell you and refund it in full.</p></section>
      <section><h2>Handmade pieces</h2><p>Each piece is made by hand, so small differences from the photos are normal. Colours can look a little different on your screen. For a piece made for you, we agree the design, price and date first.</p></section>
      <section><h2>Delivery, returns and complaints</h2><p>These have their own pages: <Link href="/shipping">delivery</Link>, <Link href="/returns">returns and refunds</Link> and <Link href="/contact#complaints">complaints</Link>.</p></section>
      <section><h2>Reviews and questions</h2><p>Only people who bought a piece can review it. We hide reviews that are abusive or show someone’s private details, not those that are merely critical.</p></section>
      <section><h2>Photos and designs</h2><p>The photos, designs and name on this site belong to us or are used with permission. Please ask before you use them.</p></section>
      <section><h2>The law</h2><p>Indian law applies. Nothing here takes away the rights that consumer law gives you.</p></section>
    </div>
  );
}
