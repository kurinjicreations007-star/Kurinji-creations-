"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { openBag } from "@/components/bag-drawer";
import { usePieces } from "@/components/pieces-provider";
import { rupees } from "@/data/shop";
import { explain } from "@/lib/account";
import { itemWords } from "@/lib/order";
import { addToBag, forgetOrder, useStore } from "@/lib/store";

type Item = { id: string; product_id: string | null; variant_id: string | null; name: string; choice: string | null; image: string | null; quantity: number; status: string; can_review: boolean; return_until: string | null; return: { kind: string; status: string; note: string | null } | null };
type Order = { id: string; number: number; token: string; created: string; status: string; payment: string; held: boolean; checking?: boolean; method: string; total_paise: number; invoice: boolean; parcels: { courier: string; tracking: string; url: string | null; status: string }[]; items: Item[] };
const words: Record<string, string> = { new: "Placed", confirmed: "Being packed", processing: "Being packed", packed: "Packed", shipped: "On its way", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" };
const reasons = ["It is damaged or not working", "It is not what I ordered", "The size or fit is wrong", "I changed my mind", "Another reason"];
const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const returnWords = (r: NonNullable<Item["return"]>) => ({
  requested: `You asked for ${r.kind === "refund" ? "a refund" : "an exchange"}. We will answer soon.`, approved: "Return accepted. Please send the piece back to us.", declined: "We could not accept this return.",
  received: "Your piece is back with us. We will send the new one.", done: r.kind === "refund" ? "Returned. Your refund is on its way or done." : "Exchanged.",
})[r.status] ?? "";

export function Orders({ db }: { db: SupabaseClient }) {
  const [orders, setOrders] = useState<Order[]>(), [msg, setMsg] = useState<{ text: string; bad?: boolean }>(), [asking, setAsking] = useState(""), [busy, setBusy] = useState(false);
  const { orders: here } = useStore(), pieces = usePieces();
  const read = useCallback(async () => { const { data, error } = await db.rpc("my_orders"); if (error) throw error; setOrders(data as Order[]); }, [db]);
  useEffect(() => { read().catch((e) => setMsg({ text: explain(e), bad: true })); }, [read]);
  const run = async (job: () => Promise<string>) => { setBusy(true); try { const text = await job(); await read(); setMsg({ text }); } catch (e) { setMsg({ text: explain(e), bad: true }); } setBusy(false); };
  const loose = orders ? here.filter((h) => !orders.some((o) => o.id === h.id)) : [];
  const claim = () => run(async () => {
    let n = 0;
    for (const o of loose) { const { data, error } = await db.rpc("claim_order", { p_id: o.id, p_token: o.token }); if (error) throw error; if (data) n++; forgetOrder(o.id); }
    return n ? `${n === 1 ? "1 order is" : `${n} orders are`} now in your account.` : "Those orders already belong to another account.";
  });
  const again = (o: Order) => {
    let missing = 0, added = 0;
    for (const i of o.items) {
      const p = pieces.find((x) => x.id === i.product_id), v = p?.variants.find((x) => x.id === i.variant_id), stock = p ? (p.variants.length ? v?.stock ?? 0 : p.stock) : 0;
      if (!p || !stock) { missing++; continue; }
      addToBag(p.slug, v?.id, Math.min(i.quantity, stock)); added++;
    }
    if (added) openBag();
    setMsg(missing ? { text: added ? `${missing === 1 ? "One piece is" : `${missing} pieces are`} not available now, so we left ${missing === 1 ? "it" : "them"} out.` : "These pieces are not available now.", bad: !added } : undefined);
  };
  const ask = (i: Item) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    void run(async () => { const { error } = await db.rpc("request_return", { p_item: i.id, p_kind: f.get("kind"), p_reason: f.get("reason"), p_details: f.get("details") }); if (error) throw error; setAsking(""); return `We have your request for ${i.name}. We will answer soon.`; });
  };
  const review = (i: Item) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    void run(async () => { const { error } = await db.rpc("write_review", { p_item: i.id, p_rating: Number(f.get("rating")) || null, p_title: f.get("title"), p_body: f.get("body") }); if (error) throw error; setAsking(""); return `Thank you for your review of ${i.name}. We read each one before it is shown.`; });
  };
  return (
    <>
      <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>
      {loose.length > 0 && <p className="notice">{loose.length === 1 ? "An order" : `${loose.length} orders`} from this device {loose.length === 1 ? "is" : "are"} not in your account yet. <button type="button" className="textbtn" disabled={busy} onClick={claim}>Add to my account</button></p>}
      {!orders ? !msg && <p className="muted">Loading your orders…</p> : !orders.length ? <><p className="lead">Orders you place while signed in appear here.</p><Link className="btn" href="/shop">Shop all pieces</Link></> : (
        <ul className="acc-orders">{orders.map((o) => { const unpaid = ["pending", "failed"].includes(o.payment) && o.held; return (
          <li key={o.id} aria-label={`Order ${o.number}`}>
            <div className="acc-head"><h2>Order {o.number}</h2><p>{o.checking ? "We are checking your payment" : unpaid ? "Not paid yet" : words[o.status] ?? o.status}, {rupees(o.total_paise / 100)}</p><p className="muted">{day(o.created)}</p></div>
            <ul className="lines">{o.items.map((i) => (
              <li key={i.id}>
                <span className="line-pic">{i.image && <Image src={i.image} alt="" fill sizes="5rem" />}</span>
                <div><h3>{i.quantity} × {i.name}</h3>{i.choice && <p className="muted">{i.choice}</p>}
                  {i.return ? <p>{returnWords(i.return)}{i.return.note && ` ${i.return.note}`}</p> : i.status !== o.status && itemWords[i.status] && <p className="muted">{itemWords[i.status]}</p>}
                  {i.return_until && asking !== i.id && <button type="button" className="textbtn" aria-label={`Return or exchange ${i.name}`} onClick={() => setAsking(i.id)}>Return or exchange until {day(i.return_until)}</button>}
                  {i.can_review && asking !== `r${i.id}` && <p><button type="button" className="textbtn" aria-label={`Write a review of ${i.name}`} onClick={() => setAsking(`r${i.id}`)}>Write a review</button></p>}
                  {asking === `r${i.id}` && <form className="stack" onSubmit={review(i)}>
                    <fieldset className="picks"><legend>How many stars?</legend><div className="opts">{[1, 2, 3, 4, 5].map((n) => <label key={n}><input type="radio" name="rating" value={n} /><span>{n}<span className="sr"> {n === 1 ? "star" : "stars"}</span></span></label>)}</div></fieldset>
                    <div className="field"><label htmlFor="title">In a few words (optional)</label><input id="title" name="title" maxLength={80} /></div>
                    <div className="field"><label htmlFor="body">Your review (optional)</label><textarea id="body" name="body" rows={4} maxLength={1500} aria-describedby="body-n" /><p className="muted" id="body-n">We show it with your first name.</p></div>
                    <div className="adm-save"><button className="btn" disabled={busy}>Send review</button><button type="button" className="textbtn" onClick={() => setAsking("")}>Cancel</button></div>
                  </form>}
                  {asking === i.id && <form className="stack" onSubmit={ask(i)}>
                    <fieldset className="picks"><legend>What would you like?</legend><label className="pick"><input type="radio" name="kind" value="refund" defaultChecked /><span>My money back</span></label><label className="pick"><input type="radio" name="kind" value="exchange" /><span>Another one instead</span></label></fieldset>
                    <div className="field"><label htmlFor="reason">Why?</label><select id="reason" name="reason">{reasons.map((r) => <option key={r}>{r}</option>)}</select></div>
                    <div className="field"><label htmlFor="details">Tell us more (optional)</label><textarea id="details" name="details" rows={3} maxLength={500} /></div>
                    <div className="adm-save"><button className="btn" disabled={busy}>Send request</button><button type="button" className="textbtn" onClick={() => setAsking("")}>Cancel</button></div>
                  </form>}
                </div>
              </li>
            ))}</ul>
            {o.parcels.map((p) => <p key={p.tracking}>Sent with {p.courier}, tracking number {p.tracking}. {p.status === "returned" ? "It could not be delivered and came back to us." : p.url && <a href={p.url} target="_blank" rel="noopener noreferrer">Track the parcel</a>}</p>)}
            <p className="sign-more"><Link className="textbtn" href={`/order/${o.id}?token=${o.token}`} aria-label={`${unpaid ? "Pay for" : "See"} order ${o.number}`}>{unpaid ? "Pay now" : "See order"}</Link>{o.invoice && <Link className="textbtn" href={`/order/${o.id}/invoice?token=${o.token}`} aria-label={`Invoice for order ${o.number}`}>Invoice</Link>}<button type="button" className="textbtn" aria-label={`Order ${o.number} again`} onClick={() => again(o)}>Order again</button></p>
          </li>
        ); })}</ul>
      )}
    </>
  );
}
