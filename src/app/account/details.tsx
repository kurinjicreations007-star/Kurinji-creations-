"use client";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { customer, explain, type Profile } from "@/lib/account";
import { phoneDigits } from "@/lib/order";

export function Details({ db, user }: { db: SupabaseClient; user: User }) {
  const [p, setP] = useState<Profile>(), [password, setPassword] = useState(""), [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  const fail = (e: unknown) => setMsg({ text: explain(e), bad: true });
  useEffect(() => { customer().then((c) => setP(c?.profile ?? { name: "", phone: "" }), fail); }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!p) return; const phone = phoneDigits(p.phone);
    if (phone && !/^[6-9]\d{9}$/.test(phone)) return setMsg({ text: "Enter a 10-digit Indian mobile number.", bad: true });
    const { error } = await db.from("customer_profiles").upsert({ user_id: user.id, name: p.name.trim(), phone, updated_at: new Date().toISOString() });
    if (error) fail(error); else setMsg({ text: "Your details are saved." });
  };
  const change = async (e: FormEvent) => {
    e.preventDefault(); if (password.length < 8) return setMsg({ text: "Use at least 8 characters for the password.", bad: true });
    const { error } = await db.auth.updateUser({ password }); if (error) return fail(error);
    setPassword(""); setMsg({ text: "Your password is changed." });
  };
  const remove = async () => {
    if (!confirm("Delete your account? Your addresses, saved pieces and sign-in are removed. This cannot be undone.")) return;
    const { error } = await db.rpc("delete_my_account"); if (error) return fail(error);
    await db.auth.signOut({ scope: "local" });
  };
  return (
    <>
      <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>
      {!p ? !msg && <p className="muted">Loading your details…</p> : <div className="narrow acc-details">
        <form className="stack" onSubmit={save} noValidate>
          <div className="field"><label htmlFor="name">Full name</label><input id="name" autoComplete="name" maxLength={100} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></div>
          <div className="field"><label htmlFor="phone">Mobile number</label><input id="phone" type="tel" inputMode="tel" autoComplete="tel" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></div>
          <div><button className="btn">Save details</button></div>
        </form>
        {user.email && <form className="stack" onSubmit={change} noValidate><h2 className="step">Change password</h2><div className="field"><label htmlFor="new-password">New password</label><input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div><div><button className="btn btn-line">Change password</button></div></form>}
        <section><h2 className="step">Delete your account</h2><p className="muted">We keep past orders for our tax records, but they are no longer linked to you.</p><button type="button" className="textbtn" onClick={remove}>Delete my account</button></section>
      </div>}
    </>
  );
}
