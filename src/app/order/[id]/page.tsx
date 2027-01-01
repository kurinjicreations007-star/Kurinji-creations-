import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { rupees, whatsappLink } from "@/data/shop";
import { arrives, itemWords } from "@/lib/order";
import { admin, HttpError, openOrder, rpc } from "@/lib/server";
import { PayAgain, Refresh } from "./pay";

// The address holds the private link, so it is never passed on to other sites.
export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string; waiting?: string }> };
type Item = { id: string; name: string; variant_title: string | null; quantity: number; unit_price_paise: number; status: string };
type Parcel = { id: string; courier: string; tracking_number: string; tracking_url: string | null; status: string };
const money = (p: number) => rupees(p / 100);
const words: Record<string, string> = { new: "We have your order.", confirmed: "We have your order and will pack it soon.", processing: "We are getting your order ready.", packed: "Your order is packed.", shipped: "Your order is on its way.", delivered: "Your order was delivered.", cancelled: "This order is cancelled.", returned: "This order was returned." };

export default async function OrderPage({ params, searchParams }: Props) {
  const { id } = await params, { token, waiting } = await searchParams;
  let o;
  try { await rpc("expire_unpaid_orders", {}); o = await openOrder(id, token); } catch (e) { if (e instanceof HttpError) notFound(); throw e; }
  const [items, parcels, refunds, invoices] = await Promise.all([admin<Item[]>(`store_order_items?order_id=eq.${o.id}&select=id,name,variant_title,quantity,unit_price_paise,status&order=name`), admin<Parcel[]>(`shipments?order_id=eq.${o.id}&select=id,courier,tracking_number,tracking_url,status&order=created_at`), admin<{ amount_paise: number; status: string }[]>(`refunds?order_id=eq.${o.id}&select=amount_paise,status`), admin<{ number: string }[]>(`invoices?order_id=eq.${o.id}&select=number`)]);
  const unpaid = ["pending", "failed"].includes(o.payment_status), payable = unpaid && o.stock_held, back = refunds.reduce((n, r) => n + r.amount_paise, 0), paid = ["paid", "partially_refunded", "refunded"].includes(o.payment_status);
  const until = o.hold_expires_at && new Date(o.hold_expires_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <div className="wrap page">
      <h1>Order {o.order_number}</h1>
      {payable ? (waiting && o.payment_status === "pending" ? <><p className="lead" role="status">Your bank has not confirmed the payment yet. This page updates by itself. If money left your account, please do not pay again.</p><Refresh /></>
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
