"use client";
import Link from "next/link";
import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { SampleNote } from "@/components/sample-note";
import { rupees, whatsappLink } from "@/data/shop";
import { check, orderMessage, states, type Delivery } from "@/lib/order";
import { emptyBag, useStore } from "@/lib/store";

const blank: Delivery = { name: "", phone: "", address: "", city: "", state: "Tamil Nadu", pin: "", note: "" };
const order: (keyof Delivery)[] = ["name", "phone", "address", "city", "state", "pin"];

export function CheckoutForm() {
  const { ready, lines, total } = useStore();
  const [d, setD] = useState(blank), [errors, setErrors] = useState<ReturnType<typeof check>>({}), [sent, setSent] = useState<{ ref: string; url: string }>(), [done, setDone] = useState(false);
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

  const set = (k: keyof Delivery) => (e: { target: { value: string } }) => { setD({ ...d, [k]: e.target.value }); if (errors[k]) setErrors({ ...errors, [k]: undefined }); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = check(d); setErrors(found);
    const first = order.find((k) => found[k]);
    if (first) { document.getElementById(first)?.focus(); return; }
    const ref = "KC-" + Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[n % 30]).join("");
    const url = whatsappLink(orderMessage(ref, lines, d));
    setSent({ ref, url }); window.open(url, "_blank", "noopener,noreferrer"); window.scrollTo(0, 0);
  };
  const aria = (k: keyof Delivery) => ({ id: k, name: k, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `${k}-e` : undefined });
  const err = (k: keyof Delivery) => errors[k] && <p className="error" id={`${k}-e`}>{errors[k]}</p>;
  const field = (k: keyof Delivery, label: string, p: InputHTMLAttributes<HTMLInputElement>) => <div className="field"><label htmlFor={k}>{label}</label><input {...aria(k)} {...p} value={d[k]} onChange={set(k)} />{err(k)}</div>;

  return (
    <form className="two" onSubmit={submit} noValidate>
      <div className="fields">
        {field("name", "Full name", { autoComplete: "name" })}
        {field("phone", "Mobile number", { autoComplete: "tel", type: "tel", inputMode: "tel" })}
        <div className="field wide"><label htmlFor="address">House, street and area</label><textarea {...aria("address")} rows={2} autoComplete="street-address" value={d.address} onChange={set("address")} />{err("address")}</div>
        {field("city", "Town or city", { autoComplete: "address-level2" })}
        {field("pin", "PIN code", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 6 })}
        <div className="field wide"><label htmlFor="state">State</label><select {...aria("state")} autoComplete="address-level1" value={d.state} onChange={set("state")}>{states.map((s) => <option key={s}>{s}</option>)}</select>{err("state")}</div>
        <div className="field wide"><label htmlFor="note">Note for us (optional)</label><textarea id="note" name="note" rows={2} maxLength={400} value={d.note} onChange={set("note")} /></div>
      </div>
      <aside className="sum" aria-label="Your order">
        <ul>{lines.map((l) => <li key={l.slug + l.option} className="sum-row"><span>{l.qty} × {l.piece.name}{l.option && `, ${l.option}`}</span><span>{rupees(l.qty * l.piece.price)}</span></li>)}</ul>
        <p className="sum-row sum-total"><span>Total for pieces</span><strong>{rupees(total)}</strong></p>
        <p className="muted">Your address goes to us in the WhatsApp message. This site does not store it. We reply with the delivery charge and how to pay.</p>
        <button className="btn" type="submit">Write my order in WhatsApp</button>
        <SampleNote show={lines.some((l) => l.piece.sample)} />
      </aside>
    </form>
  );
}
