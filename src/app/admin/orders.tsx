"use client";
import { useEffect, useState, type FormEvent } from "react";
import { rupees } from "@/data/shop";
import { post } from "@/lib/pay";
import { call, can, db, explain, must, refreshShop, type Role } from "./db";
import { Labels } from "./labels";

type Back = { id: string; kind: string; reason: string; details: string | null; status: string; staff_note: string | null };
type Item = { id: string; name: string; variant_title: string | null; quantity: number; status: string; products: { weight_grams: number | null } | null; return_requests: Back | null };
type Refund = { id: string; amount_paise: number; reason: string; status: string; error: string | null };
type Note = { id: string; body: string; author: string; created_at: string };
type Booking = { awb: string | null; label_url: string | null; error: string | null };
type Told = { kind: string; channel: string; status: string; error: string | null };
export type Order = {
  id: string; order_number: number; access_token: string; created_at: string; customer_name: string; phone: string; email: string | null; address: string | null; customer_note: string | null; status: string; payment_status: string; payment_method: string; razorpay_payment_id: string | null; upi_ref: string | null; total_paise: number;
  store_order_items: Item[]; shipments: { id: string; courier: string; tracking_number: string; status: string; news: string | null }[]; courier_bookings: Booking | null; outgoing_messages: Told[]; refunds: Refund[]; invoices: { number: string } | null; order_notes: Note[];
};
const columns = "id,order_number,access_token,created_at,customer_name,phone,email,address,customer_note,status,payment_status,payment_method,razorpay_payment_id,upi_ref,total_paise,store_order_items(id,name,variant_title,quantity,status,products(weight_grams),return_requests(id,kind,reason,details,status,staff_note)),shipments(id,courier,tracking_number,status,news),courier_bookings(awb,label_url,error),outgoing_messages(kind,channel,status,error),refunds(id,amount_paise,reason,status,error),invoices(number),order_notes(id,body,author,created_at)";
const money = (p: number) => rupees(p / 100), unpaid = (o: Order) => ["pending", "failed"].includes(o.payment_status) && o.status === "new";
/** Paid to our own UPI ID, or so the customer says. Until staff find the money, it is not paid. */
const open = (o: Order) => o.payment_method === "upi" && ["pending", "failed", "cancelled"].includes(o.payment_status), checking = (o: Order) => open(o) && !!o.upi_ref;
const due = (o: Order) => o.refunds.filter((r) => r.status !== "processed");
const returning = (o: Order) => o.store_order_items.filter((i) => i.return_requests && ["requested", "approved", "received"].includes(i.return_requests.status));
const views = {
  "To do": (o: Order) => checking(o) || (!unpaid(o) && ["new", "confirmed", "processing", "packed"].includes(o.status)) || due(o).length > 0 || returning(o).some((i) => i.return_requests!.status !== "approved"),
  "On the way": (o: Order) => o.status === "shipped", Returns: (o: Order) => returning(o).length > 0, "UPI to check": checking, "Not paid": (o: Order) => unpaid(o) && !checking(o), All: () => true,
};
const said: Record<string, string> = { new: "New", confirmed: "To pack", processing: "To pack", packed: "Packed, to send", shipped: "On the way", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" };
const paidText = (o: Order) => (checking(o) ? "Says it is paid by UPI, do not pack yet" : o.payment_status === "cod_due" ? `Collect ${money(o.total_paise)} on delivery` : unpaid(o) ? "Not paid yet, do not pack" : o.payment_status === "paid" ? "Paid" : o.payment_status === "refunded" ? "Refunded" : o.payment_status === "partially_refunded" ? "Partly refunded" : "Nothing to pay");

export function Orders({ role, find = "", courier }: { role: Role; find?: string; courier: boolean }) {
  const [asked, setAsked] = useState(find), [q, setQ] = useState(find), [labels, setLabels] = useState<Order[]>();
  const [orders, setOrders] = useState<Order[]>(), [view, setView] = useState<keyof typeof views>(find ? "All" : "To do"), [msg, setMsg] = useState<{ text: string; bad?: boolean }>(), [busy, setBusy] = useState(false);
  const read = async () => { 
    // Only letters, digits and a few marks, because the words become part of the request.
    const w = q.replace(/[^\p{L}\p{N}\s@.-]/gu, "").trim(), digits = w.replace(/[\s-]/g, ""), list = db.from("store_orders").select(columns).order("created_at", { ascending: false }).limit(200);
    const { data, error } = await (!w ? list : /^\d+$/.test(digits) ? (digits.length < 10 ? list.eq("order_number", digits) : list.eq("phone", digits.slice(-10))) : list.or(`customer_name.ilike.*${w}*,email.ilike.*${w}*`));
    if (error) throw error; setOrders(data as unknown as Order[]); };
  useEffect(() => { read().catch((e) => setMsg({ text: explain(e), bad: true })); }, [q]);
  // The customer is told after each change. Nobody waits for it here.
  const tell = async () => { const { data } = await db.auth.getSession(); await fetch("/api/messages", { method: "POST", headers: { authorization: `Bearer ${data.session?.access_token}` } }); };
  const run = async (job: () => Promise<string>) => { setBusy(true); try { setMsg({ text: await job() }); void tell().catch(() => undefined); } catch (e) { setMsg({ text: explain(e as Error), bad: true }); } await read().catch(() => undefined); setBusy(false); };
  const shown = orders?.filter(views[view]) ?? [], toLabel = shown.filter((o) => !unpaid(o) && ["new", "confirmed", "processing", "packed"].includes(o.status));
  if (labels) return <Labels orders={labels} back={() => setLabels(undefined)} />;
  return (
    <>
      <h1>Orders</h1>
      <form className="adm-search" role="search" onSubmit={(e) => { e.preventDefault(); setQ(asked.trim()); if (asked.trim()) setView("All"); }}><label htmlFor="find-order">Find an order</label><div className="with-btn"><input id="find-order" type="search" placeholder="Order number, mobile or name" value={asked} onChange={(e) => { setAsked(e.target.value); if (!e.target.value) setQ(""); }} /><button className="btn btn-line">Find</button></div></form>
      <div className="chips">{(Object.keys(views) as (keyof typeof views)[]).map((v) => <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)}>{v} ({orders?.filter(views[v]).length ?? 0})</button>)}</div>
      <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>
      {can(role, "fulfil") && toLabel.length > 1 && <p><button type="button" className="textbtn" onClick={() => setLabels(toLabel)}>Print {toLabel.length} address labels</button></p>}
      {!orders ? !msg && <p className="muted">Loading orders…</p> : !shown.length ? <p className="lead">{view === "To do" ? "Nothing to pack, answer or refund right now." : "No orders here."}</p> : <ul className="adm-orders">{shown.map((o) => <One key={o.id} o={o} run={run} busy={busy} role={role} courier={courier} label={() => setLabels([o])} />)}</ul>}
    </>
  );
}

function One({ o, run, busy, role, label, courier }: { courier: boolean; o: Order; run: (job: () => Promise<string>) => Promise<void>; busy: boolean; role: Role; label: () => void }) {
  const live = o.store_order_items.filter((i) => i.status !== "cancelled"), name = `Order ${o.order_number}`, in_ = (s: string[]) => live.filter((i) => s.includes(i.status));
  const ships = can(role, "fulfil"), toPack = unpaid(o) || !ships ? [] : in_(["confirmed", "processing"]), toSend = ships ? in_(["packed"]) : [], moving = o.shipments.filter((s) => s.status === "shipped"), canCancel = can(role, "care") && live.length > 0 && live.every((i) => ["pending", "confirmed", "processing", "packed"].includes(i.status));
  const values = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).trim()])); };
  const link = `${typeof location === "undefined" ? "" : location.origin}/order/${o.id}?token=${o.access_token}`;
  const news = `Hello ${o.customer_name}, this is Kurinji Creations about your order ${o.order_number}. ${o.status === "shipped" && moving[0] ? `It is on its way with ${moving[0].courier}, tracking number ${moving[0].tracking_number}. ` : ""}You can see it here: ${link}`;
  return (
    <li aria-label={name}>
      <div><h2>{name}</h2><p>{said[o.status] ?? o.status}. {paidText(o)}.</p><p className="muted">{new Date(o.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p></div>
      <div><ul>{o.store_order_items.map((i) => <li key={i.id}>{i.quantity} × {i.name}{i.variant_title && `, ${i.variant_title}`}{i.status === "cancelled" && <span className="muted"> cancelled</span>}</li>)}</ul><p>Total {money(o.total_paise)}</p>{o.customer_note && <p className="muted">Customer’s note: {o.customer_note}</p>}<Messages list={o.outgoing_messages} /><Notes o={o} run={run} busy={busy} /></div>
      <address>{o.customer_name}<br />{o.address?.split("\n").map((l) => <span key={l}>{l}<br /></span>)}<a href={`tel:+91${o.phone}`}>{o.phone}</a>{o.email && <><br />{o.email}</>}</address>
      <div className="adm-do">
        {open(o) && <UpiCheck o={o} name={name} run={run} busy={busy} role={role} />}
        {toPack.length > 0 && <button type="button" className="btn" disabled={busy} onClick={() => run(async () => { for (const i of toPack) await call("advance_order_item", { p_item: i.id, p_status: "packed" }); return `${name} is packed. Add the courier next.`; })}>Mark as packed</button>}
        {toSend.length > 0 && !toPack.length && courier && <Book o={o} items={toSend} run={run} busy={busy} />}
        {toSend.length > 0 && !toPack.length && <form onSubmit={(e) => { const v = values(e); void run(async () => { await call("create_shipment", { p_items: toSend.map((i) => i.id), p_courier: v.courier, p_tracking: v.tracking, p_url: v.url || null }); return `${name} is on its way.`; }); }}>
          {courier && <p className="muted">Or enter another courier by hand:</p>}<label>Courier<input name="courier" required minLength={2} /></label><label>Tracking number<input name="tracking" required minLength={4} /></label><label>Tracking link (optional)<input name="url" type="url" pattern="https://.*" placeholder="https://" /></label><button className="btn" disabled={busy}>Mark as sent</button></form>}
        {ships && moving.map((s) => <Back key={`b${s.id}`} id={s.id} name={name} run={run} busy={busy} />)}
        {ships && moving.map((s) => <form key={s.id} onSubmit={(e) => { const v = values(e); void run(async () => { await call("update_shipment", { p_id: s.id, p_status: "delivered", p_note: v.who }); return `${name} is delivered.`; }); }}>
          <p>{s.courier}, {s.tracking_number}{s.news && <><br /><span className="muted">Courier says: {s.news.toLowerCase()}</span></>}{o.courier_bookings?.awb === s.tracking_number && o.courier_bookings.label_url && <><br /><a href={o.courier_bookings.label_url} target="_blank" rel="noopener noreferrer">Parcel label</a></>}{o.courier_bookings?.awb === s.tracking_number && o.courier_bookings.error && <><br /><span className="error">{o.courier_bookings.error}</span></>}</p><label>Who received it?<input name="who" required minLength={2} /></label><button className="btn" disabled={busy}>Mark as delivered</button></form>)}
        {returning(o).map((i) => <Return key={i.id} i={i} name={name} run={run} busy={busy} role={role} />)}
        {due(o).map((r) => { const byHand = o.payment_method === "cod" || !o.razorpay_payment_id; return (
          <form key={r.id} onSubmit={(e) => { const v = values(e); if (!confirm(`Refund ${money(r.amount_paise)} to ${o.customer_name}?`)) return; void run(async () => { const { data } = await db.auth.getSession(); await post("/api/admin/refund", { id: r.id, reference: v.reference }, { authorization: `Bearer ${data.session?.access_token}` }).catch((x: Error) => { throw { code: "P0001", message: x.message }; }); return `The refund for ${name.toLowerCase()} is sent.`; }); }}>
            <p>Refund due: {money(r.amount_paise)}. {r.reason}.{r.error && <span className="error"> {r.error}.</span>}</p>
            {r.status === "processing" ? <p className="muted">Razorpay is sending it.</p> : !can(role, "refunds") ? <p className="muted">An owner or manager sends it.</p> : <>{byHand && <label>Reference of your UPI or bank transfer<input name="reference" required minLength={4} /></label>}<button className="btn" disabled={busy}>{byHand ? "I have sent the refund" : "Send the refund"}</button></>}
          </form>); })}
        {ships && !unpaid(o) && ["new", "confirmed", "processing", "packed"].includes(o.status) && <button type="button" className="textbtn" aria-label={`Address label for order ${o.order_number}`} onClick={label}>Address label</button>}
        {o.invoices && <a className="textbtn" href={`${link.replace("?", "/invoice?")}`} target="_blank" rel="noopener noreferrer" aria-label={`Invoice for order ${o.order_number}`}>Invoice</a>}
        <a className="textbtn" href={`https://wa.me/91${o.phone}?text=${encodeURIComponent(news)}`} target="_blank" rel="noopener noreferrer" aria-label={`Message the customer of order ${o.order_number}`}>Message the customer</a>
        {canCancel && !checking(o) && <button type="button" className="textbtn" disabled={busy} aria-label={`Cancel order ${o.order_number}`} onClick={() => { if (confirm(`Cancel order ${o.order_number}? The pieces go back into stock.`)) void run(async () => {
          // An unpaid order is let go in one step. Otherwise one by one, so the delivery charge is refunded with the last.
          for (const i of ["pending", "failed"].includes(o.payment_status) ? live.slice(0, 1) : live) await call("cancel_order_item", { p_item: i.id, p_reason: "Cancelled by the shop" });
          await refreshShop(); return `${name} is cancelled.${o.payment_status === "paid" ? " Send the refund next." : ""}`;
        }); }}>Cancel order</button>}
      </div>
    </li>
  );
}

const toldWords: Record<string, string> = { placed: "order received", sent: "on its way", delivered: "delivered", cancelled: "cancelled", refunded: "refund sent", return_approved: "return accepted", return_declined: "return declined", unpaid: "payment reminder", upi_missing: "payment not found" };
/** What the shop has told the customer by itself, so staff know when to write. */
function Messages({ list }: { list: Told[] }) {
  const mine = list.filter((m) => toldWords[m.kind]), sent = mine.filter((m) => m.status === "sent"), failed = mine.filter((m) => m.status === "failed");
  const say = (l: Told[]) => l.map((m) => `${toldWords[m.kind]} (${m.channel === "email" ? "email" : "WhatsApp"})`).join(", ");
  return <>{sent.length > 0 && <p className="muted">Customer told: {say(sent)}</p>}{failed.length > 0 && <p className="error">Not delivered to the customer: {say(failed)}. {failed[0].error}</p>}</>;
}
/** Staff compare the number with their own bank or UPI app. Nothing else tells the shop that the money is there. */
function UpiCheck({ o, name, run, busy, role }: { o: Order; name: string; run: (job: () => Promise<string>) => Promise<void>; busy: boolean; role: Role }) {
  const found = (ref: string | null) => run(async () => { const { data, error } = await db.rpc("confirm_upi", { p_order: o.id, p_ref: ref }); if (error) throw error; await refreshShop(); return data ? `${name} is paid. Pack it next.` : `${name} is paid, but the pieces have sold out. Send the refund next.`; });
  if (!can(role, "refunds")) return o.upi_ref ? <p className="muted">An owner or manager checks the payment.</p> : null;
  if (!o.upi_ref) return <details className="adm-notes"><summary>They paid by UPI</summary><form onSubmit={(e) => { e.preventDefault(); const ref = String(new FormData(e.currentTarget).get("ref")); if (confirm(`Is ${money(o.total_paise)} in your account?`)) void found(ref); }}><p className="muted">The customer did not enter the payment number. Take it from the payment in your own UPI or bank app.</p><label>12-digit payment number<input name="ref" inputMode="numeric" required pattern="[0-9 ]{12,16}" /></label><button className="btn btn-line" disabled={busy}>The money is here</button></form></details>;
  return <div className="adm-return" role="group" aria-label={`UPI payment for order ${o.order_number}`}>
    <p><strong>Look for {money(o.total_paise)}</strong><br />Payment number {o.upi_ref}</p><p className="muted">Open your own UPI or bank app and find it there. A picture from the customer is not proof.</p>
    <button type="button" className="btn" disabled={busy} onClick={() => { if (confirm(`Is ${money(o.total_paise)} in your account, with the number ${o.upi_ref}?`)) void found(null); }}>The money is here</button>
    <button type="button" className="textbtn" disabled={busy} onClick={() => { if (confirm(`Cancel order ${o.order_number} because the payment is not there?`)) void run(async () => { await call("refuse_upi", { p_order: o.id }); await refreshShop(); return `${name} is cancelled. The customer can enter the number again.`; }); }}>I cannot find it</button></div>;
}
/** Books the parcel with Shiprocket. */
function Book({ o, items, run, busy }: { o: Order; items: Item[]; run: (job: () => Promise<string>) => Promise<void>; busy: boolean }) {
  const known = items.reduce((n, i) => n + (i.products?.weight_grams ?? 0) * i.quantity, 0);
  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), v = (k: string) => Number(f.get(k)); void run(async () => {
      const { data } = await db.auth.getSession();
      const r = await post<{ courier: string; awb: string; pickup: boolean }>("/api/admin/courier", { id: o.id, weight: v("weight"), length: v("length"), breadth: v("breadth"), height: v("height") }, { authorization: `Bearer ${data.session?.access_token}` }).catch((x: Error) => { throw { code: "P0001", message: x.message }; });
      return `Order ${o.order_number} is booked with ${r.courier}, tracking number ${r.awb}.${r.pickup ? " They will collect it. Print the parcel label next." : " Ask for the pickup in Shiprocket."}`;
    }); }}>
      {o.courier_bookings?.error && <p className="error">{o.courier_bookings.error}</p>}
      <label>Weight with packing, in grams<input name="weight" type="number" min={1} max={30000} required defaultValue={known ? known + 100 : ""} /></label>
      <div className="adm-box" role="group" aria-label="Size of the box in centimetres">{([["length", "Length", 15], ["breadth", "Width", 10], ["height", "Height", 5]] as const).map(([k, l, d]) => <label key={k}>{l}, cm<input name={k} type="number" min={1} max={200} required defaultValue={d} /></label>)}</div>
      <button className="btn" disabled={busy}>Book with Shiprocket</button>
    </form>
  );
}

/** What staff tell each other about an order. Customers never see it. */
function Notes({ o, run, busy }: { o: Order; run: (job: () => Promise<string>) => Promise<void>; busy: boolean }) {
  const [text, setText] = useState(""), list = [...o.order_notes].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return (
    <details className="adm-notes" open={list.length > 0}><summary>Staff notes{list.length > 0 && ` (${list.length})`}</summary>
      {list.map((n) => <p key={n.id}>{n.body}<span className="muted"> {n.author}, {new Date(n.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span></p>)}
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(async () => { await must(db.from("order_notes").insert({ order_id: o.id, body: text.trim() }).select("id")); setText(""); return `Note added to order ${o.order_number}.`; }); }}><label>Add a note<textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label><button className="textbtn" disabled={busy}>Save note</button></form>
    </details>
  );
}

/** A parcel the courier could not deliver. */
function Back({ id, name, run, busy }: { id: string; name: string; run: (job: () => Promise<string>) => Promise<void>; busy: boolean }) {
  const [restock, setRestock] = useState(true), [why, setWhy] = useState("");
  return (
    <details className="adm-notes"><summary>It came back to us</summary>
      <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await call("parcel_came_back", { p_id: id, p_reason: why, p_restock: restock }); if (restock) await refreshShop(); return `${name} is marked as not delivered.`; }); }}>
        <label>Why was it not delivered?<input required minLength={3} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <label className="adm-check"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />Put the pieces back in stock</label><button className="btn btn-line" disabled={busy}>Save</button></form>
    </details>
  );
}

/** One piece coming back: answer it, then record what happens when the parcel arrives. */
function Return({ i, name, run, busy, role }: { i: Item; name: string; run: (job: () => Promise<string>) => Promise<void>; busy: boolean; role: Role }) {
  const r = i.return_requests!, [restock, setRestock] = useState(false), [note, setNote] = useState("");
  const decide = (ok: boolean) => run(async () => { await call("decide_return", { p_id: r.id, p_approve: ok, p_note: note || null }); return ok ? `The return for ${name.toLowerCase()} is accepted. Tell the customer where to send it.` : `The return for ${name.toLowerCase()} is declined.`; });
  const arrived = (refund: boolean) => run(async () => { await call("receive_return", { p_id: r.id, p_restock: restock, p_refund: refund }); if (restock) await refreshShop(); return refund ? "The piece is back. Send the refund next." : "The piece is back. Send the new one next."; });
  return (
    <div className="adm-return" role="group" aria-label={`Return of ${i.name}`}>
      <p><strong>{r.kind === "refund" ? "Wants a refund" : "Wants an exchange"}: {i.quantity} × {i.name}</strong><br />{r.reason}.{r.details && ` “${r.details}”`}</p>
      {r.status === "requested" ? !can(role, "care") ? <p className="muted">Waiting for an answer.</p> : <><label>Note to the customer<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label><button type="button" className="btn" disabled={busy} onClick={() => decide(true)}>Accept the return</button><button type="button" className="textbtn" disabled={busy} onClick={() => decide(false)}>Decline</button></>
        : !can(role, "fulfil") ? <p className="muted">{r.status === "approved" ? "Waiting for the parcel." : "The new one has to be sent."}</p>
        : r.status === "approved" ? <><p className="muted">Waiting for the parcel.</p><label className="adm-check"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />It can be sold again</label><button type="button" className="btn" disabled={busy} onClick={() => arrived(r.kind === "refund")}>{r.kind === "refund" ? "It arrived, refund it" : "It arrived, exchange it"}</button><button type="button" className="textbtn" disabled={busy} onClick={() => arrived(r.kind !== "refund")}>{r.kind === "refund" ? "It arrived, exchange it instead" : "It arrived, refund it instead"}</button></>
        : <><label>Courier and tracking number of the new piece<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label><button type="button" className="btn" disabled={busy} onClick={() => run(async () => { await call("send_exchange", { p_id: r.id, p_note: note }); await refreshShop(); return `The new piece for ${name.toLowerCase()} is sent.`; })}>The new one is sent</button></>}
    </div>
  );
}
