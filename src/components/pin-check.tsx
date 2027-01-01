"use client";
import { useState, type FormEvent } from "react";
import { rupees } from "@/data/shop";
import { arrives, type PinAnswer } from "@/lib/order";
import { setPin, useStore } from "@/lib/store";
import { supabaseKey, supabaseUrl } from "@/lib/supabase";

export function PinCheck({ cod }: { cod: boolean }) {
  const { pin } = useStore(), [typed, setTyped] = useState<string>(), [answer, setAnswer] = useState<{ text: string; bad?: boolean }>(), value = typed ?? pin;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[1-9]\d{5}$/.test(value)) { setAnswer({ text: "Enter a 6-digit PIN code.", bad: true }); return; }
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/rpc/check_pincode`, { method: "POST", headers: { apikey: supabaseKey, "content-type": "application/json" }, body: JSON.stringify({ p_pin: value }) });
      if (!res.ok) throw new Error();
      const a: PinAnswer = await res.json(); setPin(value);
      setAnswer(a.serviceable ? { text: `${arrives(a.min_date, a.max_date) || "We deliver here"}${cod ? (a.cod ? ". Cash on delivery is available" : ". Cash on delivery is not available here") : ""}${a.charge_paise == null ? "" : a.charge_paise ? `. Delivery costs ${rupees(a.charge_paise / 100)}` : ". Delivery is free"}.` } : { text: `We do not deliver to ${value} yet.`, bad: true });
    } catch { setAnswer({ text: "The PIN code could not be checked. Try again.", bad: true }); }
  };
  return (
    <form className="pin" onSubmit={submit} noValidate>
      <label htmlFor="pin-check">Delivery to your PIN code</label>
      <div><input id="pin-check" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={value} onChange={(e) => { setTyped(e.target.value); setAnswer(undefined); }} aria-describedby="pin-answer" /><button className="btn btn-line">Check</button></div>
      <p id="pin-answer" role="status" className={answer?.bad ? "error" : undefined}>{answer?.text}</p>
    </form>
  );
}
