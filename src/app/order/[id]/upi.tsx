"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { post } from "@/lib/pay";

/** Puts one value on the clipboard, because a QR code on a phone cannot be scanned by that same phone. */
export function Copy({ value, what }: { value: string; what: string }) {
  const [done, setDone] = useState("");
  return <><button type="button" className="textbtn" aria-label={`Copy the ${what}`} onClick={() => navigator.clipboard.writeText(value).then(() => setDone("Copied"), () => setDone("Press and hold it to copy"))}>Copy</button><span role="status" className="muted">{done}</span></>;
}
/** The number of the payment. With `cancel`, the customer can also let the order go. */
export function UpiNumber({ id, token, button, cancel = false }: { id: string; token: string; button: string; cancel?: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async (job: () => Promise<unknown>) => { setBusy(true); setError(""); try { await job(); } catch (e) { setError((e as Error).message); } setBusy(false); router.refresh(); };
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const reference = String(new FormData(e.currentTarget).get("reference")).replace(/\s/g, "");
    if (!/^\d{12}$/.test(reference)) { setError("Enter all 12 digits. Do not use the longer number with letters in it."); document.getElementById("reference")?.focus(); return; }
    void run(() => post("/api/pay/upi", { id, token, reference }));
  };
  return <form className="stack upi-number" onSubmit={send} noValidate>
    <div className="field"><label htmlFor="reference">12-digit number of your payment</label><input id="reference" name="reference" inputMode="numeric" autoComplete="off" maxLength={20} aria-invalid={!!error} aria-describedby="reference-n" /><p className="muted" id="reference-n">Open the payment in your UPI app. It is called UPI transaction ID, UTR or UPI Ref No.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="pay-again"><button className="btn" disabled={busy}>{busy ? "One moment…" : button}</button>
      {cancel && <button type="button" className="textbtn" disabled={busy} onClick={() => { if (confirm("Cancel this order? Only do this if you have not paid.")) void run(() => post("/api/pay/release", { id, token })); }}>I have not paid, cancel this order</button>}</div>
  </form>;
}
