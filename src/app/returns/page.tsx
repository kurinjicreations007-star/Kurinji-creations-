import type { Metadata } from "next";
import Link from "next/link";
import { getDetails } from "@/lib/contact";
import { getSelling } from "@/lib/selling";
export const metadata: Metadata = { title: "Returns and refunds", description: "How to cancel an order, return or exchange a piece, and get your money back from Kurinji Creations.", alternates: { canonical: "/returns" } };
export default async function Returns() {
  const [s, d] = await Promise.all([getSelling(), getDetails()]);
  return (
    <div className="wrap page prose">
      <h1>Returns and refunds</h1>
      <section><h2>Cancelling</h2><p>You can cancel until we send the parcel. <Link href="/contact">Write to us</Link> with your order number. We give back everything you paid and charge nothing for cancelling.</p></section>
      <section><h2>Returning or exchanging a piece</h2>
        {s.orders ? <><p>Each piece shows how many days you have to return it, counted from delivery. Send it back unworn and in its packaging.</p>
          <p>Ask for the return in <Link href="/account">your account</Link>, under the order, or write to us with your order number. We answer, then tell you where to send it.</p></>
          : <p>We agree returns with you on WhatsApp before you pay. Ask us there if you want to send a piece back.</p>}
        {d.return_address && <p>Send it to: {d.return_address.replace(/\s*\n\s*/g, ", ")}</p>}
        {d.return_postage && <p>{d.return_postage === "shop" ? "We pay for sending it back." : "You pay for sending it back, unless the piece is damaged or is not what you ordered. Then we pay."}</p>}</section>
      <section><h2>Damaged or wrong pieces</h2><p>If a piece arrives damaged, faulty or different from what you ordered, tell us and we will exchange it or refund you. This is so even for pieces that cannot otherwise be returned, such as those made for you.</p></section>
      <section><h2>Your refund</h2><p>{s.online ? "Payments made online go back to the card, UPI or account you paid with. " : ""}{s.cod || s.upi || !s.online ? "If you paid in cash, by UPI QR code or by transfer, we send the money to your UPI or bank account. " : ""}{d.refund_days ? `We send it within ${d.refund_days} ${d.refund_days === 1 ? "day" : "days"} of accepting the cancellation or receiving the piece. Your bank may take a few days more to show it.` : "We send it as soon as we have accepted the cancellation or received the piece. Your bank may take a few days to show it."}</p></section>
    </div>
  );
}
