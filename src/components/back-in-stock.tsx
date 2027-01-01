"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { Variant } from "@/data/shop";
import { post } from "@/lib/pay";

const label = (v: Variant) => [v.colour, v.size].filter(Boolean).join(", ");
/** Leaves an email address for one message when the piece is in stock again. */
export function BackInStock({ product, gone }: { product: string; gone: Variant[] }) {
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>(), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form), email = String(f.get("email")).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setMsg({ text: "Enter your email address.", bad: true }); form.querySelector<HTMLInputElement>("input")?.focus(); return; }
    setBusy(true);
    try { await post("/api/notify-me", { product, variant: f.get("variant") || null, email }); form.reset(); setMsg({ text: "Thank you. We will send you one email when it is back." }); } catch (x) { setMsg({ text: (x as Error).message, bad: true }); }
    setBusy(false);
  };
  return (
    <form className="stack back" onSubmit={submit} noValidate>
      {gone.length > 0 && <div className="field"><label htmlFor="back-which">Which one?</label><select id="back-which" name="variant">{gone.map((v) => <option key={v.id} value={v.id}>{label(v)}</option>)}</select></div>}
      <div className="field"><label htmlFor="back-email">Your email</label><div className="with-btn"><input id="back-email" name="email" type="email" autoComplete="email" maxLength={200} aria-describedby="back-msg back-note" aria-invalid={msg?.bad} /><button className="btn" disabled={busy}>Tell me when it is back</button></div></div>
      <p id="back-msg" role="status" className={msg?.bad ? "error" : undefined}>{msg?.text}</p>
      <p id="back-note" className="muted">We use your address for this one email, then delete the request. <Link href="/privacy">Privacy</Link></p>
    </form>
  );
}
