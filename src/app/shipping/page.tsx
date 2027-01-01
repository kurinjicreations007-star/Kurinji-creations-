import type { Metadata } from "next";
import Link from "next/link";
import { deliveryWords } from "@/lib/order";
import { getSelling } from "@/lib/selling";
export const metadata: Metadata = { title: "Delivery", description: "What delivery costs, how long it takes and how to follow your parcel from Kurinji Creations.", alternates: { canonical: "/shipping" } };
export default async function Shipping() {
  const s = await getSelling();
  return (
    <div className="wrap page prose">
      <h1>Delivery</h1>
      <section><h2>Where and what it costs</h2><p>We deliver in India. {s.orders ? `${deliveryWords(s)} You see the charge before you order.` : "The charge depends on your PIN code and the piece. We tell you on WhatsApp before you pay."}</p></section>
      <section><h2>How long it takes</h2><p>{s.orders && s.pins ? "Enter your PIN code on a piece or at checkout to see the dates." : "It depends on your PIN code. Ask us and we will tell you before you pay."} Pieces made to order take longer, and we agree the date with you first.</p></section>
      <section><h2>Following your parcel</h2><p>{s.orders ? "Your order page shows the courier and the tracking number once we send it." : "We send you the courier’s name and the tracking number on WhatsApp."}</p></section>
      <section><h2>If something goes wrong</h2><p>If the parcel is late, damaged or does not arrive, <Link href="/contact">write to us</Link>. If it arrives damaged, take a photo of the parcel and the piece before you throw anything away. It helps us claim from the courier.</p></section>
    </div>
  );
}
