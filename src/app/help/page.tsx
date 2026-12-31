import type { Metadata } from "next";
import { whatsappLink } from "@/data/shop";
export const metadata: Metadata = { title: "Ordering, sizes and care", description: "How to order from Kurinji Creations, find your ring or bangle size, and look after your jewellery." };

const rings = [8, 10, 12, 14, 16, 18, 20], bangles = [["2.2", "54.0"], ["2.4", "57.2"], ["2.6", "60.3"], ["2.8", "63.5"]];
export default function Help() {
  return (
    <div className="wrap page prose">
      <h1>Ordering, sizes and care</h1>
      <section id="ordering"><h2>Ordering and payment</h2>
        <p>Add pieces to your bag and enter your address. The site writes an order message and opens WhatsApp, where you press send. We reply to confirm the pieces, the delivery charge and how to pay. Nothing is charged on this site.</p></section>
      <section id="returns"><h2>Delivery and returns</h2>
        <p>Delivery time and cost depend on your PIN code and the piece, so we tell you both before you pay. Ask us about returns and exchanges in the same chat, before you pay.</p></section>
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
