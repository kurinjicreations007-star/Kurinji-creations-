import type { Metadata } from "next";
import Link from "next/link";
import { whatsappLink } from "@/data/shop";
import { deliveryWords } from "@/lib/order";
import { getSelling } from "@/lib/selling";
export const metadata: Metadata = { title: "Ordering, sizes and care", description: "How to order from Kurinji Creations, find your ring or bangle size, and look after your jewellery.", alternates: { canonical: "/help" } };

const rings = [8, 10, 12, 14, 16, 18, 20], bangles = [["2.2", "54.0"], ["2.4", "57.2"], ["2.6", "60.3"], ["2.8", "63.5"]];
export default async function Help() {
  const s = await getSelling();
  return (
    <div className="wrap page prose">
      <h1>Ordering, sizes and care</h1>
      <section id="ordering"><h2>Ordering and payment</h2>
        {s.orders ? <><p>Add pieces to your bag, enter your address and see the full price before you order. {[s.online && "Pay online by UPI, card or net banking through Razorpay.", s.upi && "Pay our UPI ID by QR code and enter the payment number. We confirm your order once we have found the money.", s.cod && "Pay in cash when the parcel arrives."].filter(Boolean).join(" ")} {s.online && "Card and UPI details go only to Razorpay, never to us."}</p>
          <p>Keep the link to your order page. It shows when your order is packed and sent.</p></>
          : <p>Add pieces to your bag and enter your address. The site writes an order message and opens WhatsApp, where you press send. We reply to confirm the pieces, the delivery charge and how to pay. Nothing is charged on this site.</p>}</section>
      <section id="returns"><h2>Delivery and returns</h2>
        <p>{s.orders ? `${deliveryWords(s)} ${s.pins ? "Enter your PIN code on any piece to see when it arrives." : "Ask us how long delivery takes to your PIN code."}` : "Delivery time and cost depend on your PIN code and the piece, so we tell you both before you pay."} </p><p>Read more about <Link href="/shipping">delivery</Link> and <Link href="/returns">returns and refunds</Link>.</p></section>
      <section id="sizes"><h2>Find your size</h2>
        <p>For a ring, wrap a strip of paper around your finger, mark where it meets, and measure the length. For a bangle, measure across the inside of one that fits. If you fall between two sizes, take the larger one.</p>
        <div className="tables">
          <table><caption>Rings</caption><thead><tr><th scope="col">Indian size</th><th scope="col">Around the finger, about</th></tr></thead><tbody>{rings.map((r) => <tr key={r}><th scope="row">{r}</th><td>{r + 40} mm</td></tr>)}</tbody></table>
          <table><caption>Bangles</caption><thead><tr><th scope="col">Size</th><th scope="col">Across the inside</th></tr></thead><tbody>{bangles.map(([s, mm]) => <tr key={s}><th scope="row">{s}</th><td>{mm} mm</td></tr>)}</tbody></table>
        </div></section>
      <section id="care"><h2>Looking after your jewellery</h2>
        <ul><li>Put jewellery on last, after perfume, oil and make-up.</li><li>Take it off before bathing, swimming or sleeping.</li><li>Wipe it with a soft dry cloth and keep each piece in its own pouch.</li></ul></section>
      <p><a className="btn" href={whatsappLink("Hello Kurinji Creations, I have a question.")} target="_blank" rel="noopener noreferrer">Ask us on WhatsApp</a></p>
    </div>
  );
}
