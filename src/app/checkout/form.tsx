"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AddressFields } from "@/components/address-fields";
import { SampleNote } from "@/components/sample-note";
import { rupees, whatsappLink } from "@/data/shop";
import { accountHeader, customer, saveAddress, signedInHere, type Customer } from "@/lib/account";
import { placeOf, samePlace } from "@/lib/address";
import { arrives, check, orderMessage, phoneDigits, type Delivery, type Quote } from "@/lib/order";
import { pay, post, type PayDetails } from "@/lib/pay";
import type { Selling } from "@/lib/selling";
import { settle, track } from "@/lib/track";
import { countVisit } from "@/lib/visits";
import { emptyBag, rememberOrder, setCoupon, setPin, useStore } from "@/lib/store";

const blank: Delivery = { name: "", phone: "", email: "", address: "", city: "", state: "Tamil Nadu", pin: "", note: "" };
const order: (keyof Delivery)[] = ["name", "phone", "email", "address", "city", "pin", "state"];
const money = (paise: number) => rupees(paise / 100);
type Placed = { id: string; token: string; number: number; placed: boolean; mine: boolean; total: number; upi?: boolean; pay: PayDetails };

export function CheckoutForm({ selling }: { selling: Selling }) {
  const { ready, lines, total, pin, coupon } = useStore();
  const [typed, setTyped] = useState<Partial<Delivery>>({}), [errors, setErrors] = useState<ReturnType<typeof check>>({}), [sent, setSent] = useState<{ ref: string; url: string }>(), [done, setDone] = useState(false);
  const [quote, setQuote] = useState<Quote>(), [quoted, setQuoted] = useState(""), [again, setAgain] = useState(0), [problem, setProblem] = useState(""), [busy, setBusy] = useState(""), [code, setCode] = useState("");
  const [method, setMethod] = useState<"razorpay" | "upi" | "cod">(selling.online ? "razorpay" : selling.upi ? "upi" : "cod"), [delivery, setDelivery] = useState<"standard" | "express">("standard"), [chat, setChat] = useState(false), [news, setNews] = useState(false);
  const attempt = useRef<{ body: string; key: string }>(undefined);
  const [who, setWho] = useState<Customer>(), [chosen, setChosen] = useState(""), [keep, setKeep] = useState(true);
  const from = who?.addresses.find((a) => a.id === chosen);
  // What was typed wins, then the address picked from the account, then what is known about the customer.
  const d: Delivery = { ...blank, pin, ...(who && { name: who.profile.name, phone: who.profile.phone, email: who.email }), ...(from && placeOf(from)), ...typed }, sample = lines.some((l) => l.piece.sample), online = selling.orders && !sample && !chat;
  const items = useMemo(() => lines.map((l) => ({ product_id: l.piece.id, variant_id: l.variant?.id ?? null, quantity: l.qty })), [lines]);
  const phone = /^[6-9]\d{9}$/.test(phoneDigits(d.phone)) ? phoneDigits(d.phone) : "";
  const ask = online && items.length ? JSON.stringify({ items, coupon, pincode: /^\d{6}$/.test(d.pin) ? d.pin : "", delivery, payment_method: method, phone: coupon ? phone : "" }) : "";
  useEffect(() => { if (signedInHere()) customer().then((c) => { if (c) { setWho(c); setChosen(c.addresses[0]?.id ?? ""); } }, () => undefined); }, []);
  const started = ready && lines.length > 0;
  useEffect(() => { if (started) countVisit("checkout"); }, [started]);
  const things = () => lines.map((l) => ({ id: l.variant?.id ?? l.piece.id, name: l.piece.name, price: l.price, quantity: l.qty, type: l.piece.type.name }));
  useEffect(() => { if (started) track("checkout", things()); }, [started]); // once, with the bag as it was
  // The database works out the bill again whenever something that affects it changes.
  useEffect(() => {
    if (!ask) return;
    let old = false;
    const t = setTimeout(() => (coupon ? accountHeader() : Promise.resolve({})).then((h) => post<Quote>("/api/quote", JSON.parse(ask), h)).then((q) => { if (!old) { setQuote(q); setQuoted(ask); setProblem((p) => (p.startsWith("Prices:") ? "" : p)); } }, (e: Error) => { if (!old) setProblem(`Prices: ${e.message}`); }), 200);
    return () => { old = true; clearTimeout(t); };
  }, [ask, again, coupon]);
  useEffect(() => { if (/^\d{6}$/.test(d.pin)) setPin(d.pin); }, [d.pin]);
  useEffect(() => { if (!quote) return; if (!quote.express_available) setDelivery("standard"); if (!quote.cod_available && (selling.online || selling.upi)) setMethod((m) => (m === "cod" ? (selling.online ? "razorpay" : "upi") : m)); }, [quote, selling.online, selling.upi]);

  if (busy === "done") return <p className="lead" role="status">Opening your order…</p>;
  if (done) return <><p className="lead">Thank you. We will reply on WhatsApp to confirm your order{sent && ` ${sent.ref}`}.</p><Link className="btn" href="/shop">Keep looking</Link></>;
  if (!ready) return <p className="muted">Opening your bag…</p>;
  if (!lines.length) return <><p className="lead">Your bag is empty, so there is nothing to order yet.</p><Link className="btn" href="/shop">Shop all pieces</Link></>;
  if (sent) return (
    <div className="sent" role="status">
      <h2>Press send in WhatsApp</h2>
      <p>Your order {sent.ref} is written and ready. It reaches us only when you send the message.</p>
      <p><a className="btn" href={sent.url} target="_blank" rel="noopener noreferrer">Open WhatsApp</a></p>
      <p className="sent-more"><button type="button" className="textbtn" onClick={() => { emptyBag(); setDone(true); }}>I have sent it, empty my bag</button><button type="button" className="textbtn" onClick={() => setSent(undefined)}>Change the address</button></p>
    </div>
  );

  const set = (k: keyof Delivery, v: string) => { setTyped({ ...typed, [k]: v }); if (errors[k]) setErrors({ ...errors, [k]: undefined }); };
  const newAddress = !!who && !who.addresses.some((a) => samePlace(a, d));
  const fresh = quoted === ask ? quote : undefined;
  const place = async () => {
    if (busy || !fresh) return;
    const body = { items, coupon: fresh.coupon ?? "", delivery, payment_method: method, address: d, whatsapp: news, note: d.note, expected: fresh.total_paise }, same = JSON.stringify(body);
    // The same order keeps the same key, so a double tap or a retry can never place it twice.
    if (attempt.current?.body !== same) attempt.current = { body: same, key: crypto.randomUUID() };
    setBusy("Placing your order…"); setProblem("");
    let o: Placed;
    try { o = await post<Placed>("/api/order", { ...body, key: attempt.current.key }, await accountHeader()); }
    catch (e) { setProblem((e as Error).message); setBusy(""); setAgain(again + 1); return; }
    // An order in an account is found there, so a shared computer does not keep it.
    if (!o.mine) rememberOrder({ id: o.id, token: o.token, number: o.number });
    if (o.mine && newAddress && keep) void saveAddress(d).catch(() => undefined);
    let state = "paid";
    // Whatever happens in the payment window, the order exists and its page can open the payment again.
    if (o.upi) state = "upi"; // paid on the order page, and confirmed by us later
    else if (!o.placed) { setBusy("Waiting for your payment…"); state = await pay(o.id, o.token, o.pay).catch(() => "closed"); }
    setBusy("done"); if (state !== "closed") emptyBag();
    if (state === "paid") { track("purchase", things(), { value: o.total / 100, order: o.number }); await settle(); }
    // A fresh page load, so nothing that counts visits comes along to the private order page.
    location.replace(`/order/${o.id}?token=${o.token}${state === "waiting" ? "&waiting=1" : ""}`);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = check(d); setErrors(found);
    const first = order.find((k) => found[k]);
    if (first) { document.getElementById(first)?.focus(); return; }
    if (online) { void place(); return; }
    const ref = "KC-" + Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[n % 30]).join("");
    const url = whatsappLink(orderMessage(ref, lines, d));
    setSent({ ref, url }); countVisit("whatsapp"); track("whatsapp", things()); window.open(url, "_blank", "noopener,noreferrer"); window.scrollTo(0, 0);
  };
  const radio = (name: string, on: boolean, pick: () => void, title: string, note: string, off = false) => <label className={off ? "pick off" : "pick"}><input type="radio" name={name} checked={on} disabled={off} onChange={pick} /><span>{title}<span className="muted">{note}</span></span></label>;
  const problems = quote?.problems ?? [], payable = method === "cod" ? quote?.cod_available : method === "upi" ? selling.upi : selling.online;

  return (
    <form className="two" onSubmit={submit} noValidate>
      <div className="stack">
        <h2 className="step">Delivery address</h2>
        {who ? who.addresses.length > 0 && <div className="field"><label htmlFor="which">Deliver to</label><select id="which" value={chosen} onChange={(e) => { setChosen(e.target.value); setTyped({ note: d.note, email: d.email, ...(!e.target.value && { name: d.name, phone: d.phone, address: "", city: "", pin: "" }) }); setErrors({}); }}>{who.addresses.map((a) => <option key={a.id} value={a.id}>{a.name}, {a.address.split("\n")[0].slice(0, 40)}, {a.city}</option>)}<option value="">Another address</option></select></div>
          : <p className="muted">Have an account? <Link href="/account">Sign in</Link> to fill this in. You can also order without one.</p>}
        <div className="fields">
          <AddressFields d={d} errors={errors} set={set} email={online} />
          <div className="field wide"><label htmlFor="note">Note for us (optional)</label><textarea id="note" name="note" rows={2} maxLength={400} value={d.note} onChange={(e) => set("note", e.target.value)} /></div>
          {online && selling.whatsapp && <label className="adm-check wide"><input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} />Send me news about this order on WhatsApp</label>}
          {online && newAddress && <label className="adm-check wide"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Keep this address in my account</label>}
        </div>
        {online && <>
          {quote?.express_available && <fieldset className="picks"><legend>Delivery</legend>
            {radio("delivery", delivery === "standard", () => setDelivery("standard"), "Standard", quote.standard_paise && !(quote.free_above_paise !== null && quote.subtotal_paise - quote.discount_paise >= quote.free_above_paise) ? money(quote.standard_paise) : "Free")}
            {radio("delivery", delivery === "express", () => setDelivery("express"), "Express", money(quote.express_paise ?? 0))}
          </fieldset>}
          <fieldset className="picks"><legend>Payment</legend>
            {selling.online && radio("method", method === "razorpay", () => setMethod("razorpay"), "Pay online", "UPI, cards, net banking and wallets, through Razorpay")}
            {selling.upi && radio("method", method === "upi", () => setMethod("upi"), "UPI QR code", "Scan or copy our UPI ID in Google Pay, PhonePe, Paytm or any UPI app")}
            {selling.cod && radio("method", method === "cod", () => setMethod("cod"), "Cash on delivery", quote && !quote.cod_available ? "Not available for this order or PIN code" : quote?.cod_fee_setting_paise ? `${money(quote.cod_fee_setting_paise)} extra` : "Pay when the parcel arrives", !!quote && !quote.cod_available)}
          </fieldset>
        </>}
      </div>
      <aside className="sum" aria-label="Your order">
        <ul>{lines.map((l) => <li key={l.slug + l.option} className="sum-row"><span>{l.qty} × {l.piece.name}{l.choice && `, ${l.choice}`}</span><span>{rupees(l.qty * l.price)}</span></li>)}</ul>
        {!online ? <>
          <div className="pay"><p className="sum-row sum-total"><span>Total for pieces</span><strong>{rupees(total)}</strong></p><button className="btn" type="submit">Write my order in WhatsApp</button></div>
          <p className="muted">Your address goes to us in the WhatsApp message. This site does not store it. We reply with the delivery charge and how to pay.</p>
          {chat && <button type="button" className="textbtn" onClick={() => setChat(false)}>Order here instead</button>}
        </> : <>
          <div className="field"><label htmlFor="coupon">Coupon code</label>
            {coupon ? <p className="sum-row"><span>{coupon}</span><button type="button" className="textbtn" aria-label={`Remove coupon ${coupon}`} onClick={() => setCoupon("")}>Remove</button></p>
              : <div className="with-btn"><input id="coupon" value={code} maxLength={40} autoComplete="off" autoCapitalize="characters" onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (code.trim()) setCoupon(code.trim().toUpperCase()); } }} /><button type="button" className="btn btn-line" onClick={() => { if (code.trim()) { setCoupon(code.trim().toUpperCase()); setCode(""); } }}>Apply</button></div>}
            {coupon && quote?.coupon_error && <p className="error" role="alert">{quote.coupon_error}</p>}
          </div>
          <div className="bill" aria-busy={!fresh} aria-live="polite">{quote && <>
            <p className="sum-row"><span>Pieces</span><span>{money(quote.subtotal_paise)}</span></p>
            {quote.discount_paise > 0 && <p className="sum-row"><span>Discount</span><span>−{money(quote.discount_paise)}</span></p>}
            <p className="sum-row"><span>Delivery</span><span>{quote.shipping_paise ? money(quote.shipping_paise) : "Free"}</span></p>
            {quote.cod_fee_paise > 0 && <p className="sum-row"><span>Cash on delivery</span><span>{money(quote.cod_fee_paise)}</span></p>}
            <p className="sum-row sum-total"><span>To pay</span><strong>{money(quote.total_paise)}</strong></p>
            <p className="muted">Inclusive of all taxes. {arrives(quote.delivery.min_date, quote.delivery.max_date)}</p>
          </>}</div>
          <div className="pay">
            {problems.map((p) => <p key={p.message} className="error" role="alert">{p.message} {p.code !== "pincode" && <Link href="/bag">Change your bag</Link>}</p>)}
            {problem && <p className="error" role="alert">{problem.replace(/^Prices: /, "")} {problem.startsWith("Prices: ") && <button type="button" className="textbtn" onClick={() => setAgain(again + 1)}>Try again</button>}</p>}
            {method === "cod" && quote && <p className="pay-total" data-total={money(quote.total_paise)} aria-hidden="true" />}
            <button className="btn" type="submit" disabled={!!busy || !fresh || !payable || problems.length > 0}>{busy || (!quote ? "Working out your total…" : method === "cod" ? "Place order" : method === "upi" ? `Continue to pay ${money(quote.total_paise)}` : `Pay ${money(quote.total_paise)}`)}</button>
          </div>
          <p className="muted">We use your details to deliver this order{selling.email && " and to write to you about it"}. See our <Link href="/privacy">privacy page</Link>, <Link href="/terms">terms</Link> and <Link href="/returns">returns</Link>.</p>
          <button type="button" className="textbtn" onClick={() => setChat(true)}>Order on WhatsApp instead</button>
        </>}
        <SampleNote show={sample} />
      </aside>
    </form>
  );
}
