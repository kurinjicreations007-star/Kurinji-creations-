import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { rupees, whatsappLink } from "@/data/shop";
import { arrives, itemWords } from "@/lib/order";
import { Qr } from "@/components/qr";
import { admin, HttpError, openOrder, rpc, type OrderRow } from "@/lib/server";
import { upiLink, upiOk, type Upi } from "@/lib/upi";
import { PayAgain, Refresh } from "./pay";
import { Copy, UpiNumber } from "./upi";

// The address holds the private link, so it is never passed on to other sites.
export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string; waiting?: string }> };
type Item = { id: string; name: string; variant_title: string | null; quantity: number; unit_price_paise: number; status: string };
type Parcel = { id: string; courier: string; tracking_number: string; tracking_url: string | null; status: string };
const money = (p: number) => rupees(p / 100);
const words: Record<string, string> = { new: "We have your order.", confirmed: "We have your order and will pack it soon.", processing: "We are getting your order ready.", packed: "Your order is packed.", shipped: "Your order is on its way.", delivered: "Your order was delivered.", cancelled: "This order is cancelled.", returned: "This order was returned." };

/** Paying the shop's own UPI ID: the code, then the number of the payment, then waiting for us to find the money. */
function PayByUpi({ o, to, until }: { o: OrderRow; to?: Upi; until: string | null }) {
  const chat = (text: string) => whatsappLink(`Hello Kurinji Creations, ${text} for order ${o.order_number} (${money(o.total_paise)}).${o.upi_ref ? ` The payment number is ${o.upi_ref}.` : ""}`);
  if (o.upi_ref) return <div className="upi-wait"><p className="lead" role="status">Thank you. We are checking your payment.</p>
    <p>Your payment number is {o.upi_ref}. A person looks for it in our bank account, so this can take a while. {o.status === "cancelled" ? "The time to pay was over. If the pieces have sold out since, we send your money back." : "We are holding your pieces."} Please do not pay again. Open this page later to see that it is confirmed.</p>
    <p className="sent-more"><a className="btn" href={chat("I have paid by UPI")} target="_blank" rel="noopener noreferrer">Tell us on WhatsApp</a></p>
    <details><summary>The number is wrong</summary><UpiNumber key={o.upi_ref} id={o.id} token={o.access_token} button="Correct the number" /></details></div>;
  if (o.status === "cancelled") return <div><p className="lead">{o.upi_refused ? "We could not find your payment, so this order was cancelled." : "This order was cancelled because it was not paid."}</p>
    <details open={o.upi_refused}><summary>I have paid for it</summary><p>{o.upi_refused && "Check the number in your UPI app and enter it again, or send us a picture of the payment on WhatsApp. "}If the pieces have sold out since, we send your money back.</p><UpiNumber id={o.id} token={o.access_token} button="Check my payment" /><p><a href={chat("I have paid by UPI")} target="_blank" rel="noopener noreferrer">Write to us on WhatsApp</a></p></details></div>;
  if (!to || !upiOk(to.id)) return <p className="lead">We cannot show our UPI code right now. <a href={chat("I want to pay")} target="_blank" rel="noopener noreferrer">Write to us on WhatsApp</a> to pay.</p>;
  const link = upiLink(to, o.total_paise, `Order ${o.order_number}`);
  return <><p className="lead">Pay {money(o.total_paise)} by UPI to finish your order. We are holding your pieces{until && ` until ${until}`}.</p>
    <ol className="upi"><li><h2>Pay {money(o.total_paise)}</h2><Qr text={link} label={`QR code to pay ${money(o.total_paise)} to ${to.name}`} />
      <div className="upi-to"><p>Scan this code with any UPI app.<span className="upi-app"> If you are on your phone, copy our UPI ID into your UPI app, or try the button.</span></p>
        <dl><div><dt>UPI ID</dt><dd><span>{to.id}</span> <Copy value={to.id} what="UPI ID" /></dd></div><div><dt>Name</dt><dd>{to.name}</dd></div><div><dt>Amount</dt><dd><span>{money(o.total_paise)}</span> <Copy value={(o.total_paise / 100).toFixed(2)} what="amount" /></dd></div></dl>
        <p className="upi-app"><a className="btn btn-line" href={link}>Open my UPI app</a></p><p className="muted">Check that the name is {to.name} before you pay.<span className="upi-app"> Some apps do not accept the button. Copy the UPI ID then.</span></p></div></li>
      <li><h2>Enter the payment number</h2><p>Come back here after you have paid. Without this number we cannot know that the payment is yours.</p><UpiNumber id={o.id} token={o.access_token} button="I have paid" cancel /></li></ol></>;
}

export default async function OrderPage({ params, searchParams }: Props) {
  const { id } = await params, { token, waiting } = await searchParams;
  let o;
  try { await rpc("expire_unpaid_orders", {}); o = await openOrder(id, token); } catch (e) { if (e instanceof HttpError) notFound(); throw e; }
  const byUpi = o.payment_method === "upi" && ["pending", "failed", "cancelled"].includes(o.payment_status);
  const [items, parcels, refunds, invoices, upi] = await Promise.all([admin<Item[]>(`store_order_items?order_id=eq.${o.id}&select=id,name,variant_title,quantity,unit_price_paise,status&order=name`), admin<Parcel[]>(`shipments?order_id=eq.${o.id}&select=id,courier,tracking_number,tracking_url,status&order=created_at`), admin<{ amount_paise: number; status: string }[]>(`refunds?order_id=eq.${o.id}&select=amount_paise,status`), admin<{ number: string }[]>(`invoices?order_id=eq.${o.id}&select=number`), byUpi ? admin<{ value: Upi }[]>("store_settings?key=eq.upi&select=value") : []]);
  const unpaid = ["pending", "failed"].includes(o.payment_status), payable = unpaid && o.stock_held, back = refunds.reduce((n, r) => n + r.amount_paise, 0), paid = ["paid", "partially_refunded", "refunded"].includes(o.payment_status);
  const until = o.hold_expires_at && new Date(o.hold_expires_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <div className="wrap page">
      <h1>Order {o.order_number}</h1>
      {byUpi ? <PayByUpi o={o} to={upi[0]?.value} until={until || null} /> : payable ? (waiting && o.payment_status === "pending" ? <><p className="lead" role="status">Your bank has not confirmed the payment yet. This page updates by itself. If money left your account, please do not pay again.</p><Refresh /></>
        : <><p className="lead">{o.payment_status === "failed" ? "The payment did not go through." : "This order is not paid yet."} We are holding your pieces{until && ` until ${until}`}.</p><PayAgain id={o.id} token={o.access_token} amount={money(o.total_paise)} /></>)
        : <p className="lead">{o.status === "cancelled" && !paid ? "This order was cancelled and nothing was charged for it." : `Thank you, ${o.customer_name}. ${words[o.status] ?? ""}`}</p>}
      {back > 0 && <p className="notice">{refunds.every((r) => r.status === "processed") ? `We sent back ${money(back)}.` : `We owe you a refund of ${money(back)} and will send it to you.`}</p>}
      <div className="two">
        <div className="stack">
          {parcels.map((p) => <p key={p.id}>Sent with {p.courier}, tracking number {p.tracking_number}. {p.status === "returned" ? "It could not be delivered and came back to us." : p.tracking_url && <a href={p.tracking_url} target="_blank" rel="noopener noreferrer">Track the parcel</a>}</p>)}
          <h2 className="step">Delivery</h2>
          <address>{o.customer_name}<br />{o.address.split("\n").map((l) => <span key={l}>{l}<br /></span>)}{o.phone}</address>
          {o.status !== "cancelled" && !payable && arrives(o.estimate_min, o.estimate_max) && <p>{arrives(o.estimate_min, o.estimate_max)}.</p>}
          {invoices.length > 0 && <p><Link href={`/order/${o.id}/invoice?token=${o.access_token}`}>Invoice {invoices[0].number}</Link></p>}
          <p className="muted">Keep this page’s link, or <Link href="/account">add the order to your account</Link>. Anyone who has the link can open it.{o.status === "delivered" && " You can ask for a return or exchange from your account."}</p>
          <p className="sent-more"><a className="textbtn" href={whatsappLink(`Hello Kurinji Creations, this is about my order ${o.order_number}.`)} target="_blank" rel="noopener noreferrer">Ask about this order</a><Link className="textbtn" href="/shop">Keep looking</Link></p>
        </div>
        <aside className="sum" aria-label="Your order">
          <ul>{items.map((i) => <li key={i.id} className="sum-row"><span>{i.quantity} × {i.name}{i.variant_title && `, ${i.variant_title}`}{i.status !== o.status && itemWords[i.status] && <span className="muted"> {itemWords[i.status]}</span>}</span><span>{money(i.unit_price_paise * i.quantity)}</span></li>)}</ul>
          {o.discount_paise > 0 && <p className="sum-row"><span>Discount{o.coupon_code && ` (${o.coupon_code})`}</span><span>−{money(o.discount_paise)}</span></p>}
          <p className="sum-row"><span>Delivery</span><span>{o.shipping_paise ? money(o.shipping_paise) : "Free"}</span></p>
          {o.cod_fee_paise > 0 && <p className="sum-row"><span>Cash on delivery</span><span>{money(o.cod_fee_paise)}</span></p>}
          {o.status !== "cancelled" && o.total_paise > 0 && <p className="sum-row sum-total"><span>{paid ? "Paid" : o.payment_method === "cod" ? "Pay on delivery" : "To pay"}</span><strong>{money(o.total_paise)}</strong></p>}
        </aside>
      </div>
    </div>
  );
}
