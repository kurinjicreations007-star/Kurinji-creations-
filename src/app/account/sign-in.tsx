"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { explain } from "@/lib/account";
import { phoneDigits } from "@/lib/order";
import { supabaseKey, supabaseUrl } from "@/lib/supabase";

type Way = "in" | "new" | "phone" | "code";
const titles: Record<Way, string> = { in: "Sign in", new: "Create an account", phone: "Sign in with a code", code: "Enter the code" };
const Field = ({ label, ...p }: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string }) => <div className="field"><label htmlFor={p.id}>{label}</label><input {...p} /></div>;

export function SignIn({ db }: { db: SupabaseClient }) {
  const [way, setWay] = useState<Way>("in"), [v, setV] = useState({ name: "", email: "", password: "", phone: "", code: "" }), [error, setError] = useState(""), [info, setInfo] = useState(""), [busy, setBusy] = useState(false), [on, setOn] = useState({ google: false, phone: false });
  // Google and text messages appear by themselves once they are switched on in Supabase.
  useEffect(() => { fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseKey } }).then((r) => r.json()).then((s) => setOn({ google: !!s.external?.google, phone: !!s.external?.phone }), () => undefined); }, []);
  const go = (w: Way) => { setWay(w); setError(""); setInfo(""); }, set = (k: keyof typeof v) => ({ id: k, value: v[k], onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });
  const back = `${typeof location === "undefined" ? "" : location.origin}/account`, email = v.email.trim(), phone = `+91${phoneDigits(v.phone)}`;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(""); setInfo("");
    if (way === "new" && v.name.trim().length < 2) return setError("Enter your name.");
    if (way === "new" && v.password.length < 8) return setError("Use at least 8 characters for the password.");
    if (way === "phone" && !/^\+91[6-9]\d{9}$/.test(phone)) return setError("Enter a 10-digit Indian mobile number.");
    setBusy(true);
    try {
      if (way === "in") { const r = await db.auth.signInWithPassword({ email, password: v.password }); if (r.error) throw r.error; }
      else if (way === "new") {
        const r = await db.auth.signUp({ email, password: v.password, options: { data: { full_name: v.name.trim() }, emailRedirectTo: back } }); if (r.error) throw r.error;
        // The same words whether or not the email has an account, so nobody can find out who shops here.
        if (!r.data.session) { go("in"); setInfo(`We sent a link to ${email}. Open it to finish. If you already have an account, just sign in.`); }
      } else if (way === "phone") { const r = await db.auth.signInWithOtp({ phone }); if (r.error) throw r.error; go("code"); setInfo(`We sent a code to ${phone}.`); }
      else { const r = await db.auth.verifyOtp({ phone, token: v.code.trim(), type: "sms" }); if (r.error) throw r.error; }
    } catch (x) { setError(explain(x)); }
    setBusy(false);
  };
  const forgot = async () => {
    setError(""); setInfo("");
    if (!email.includes("@")) return setError("Enter your email first, then ask for the link.");
    const { error: x } = await db.auth.resetPasswordForEmail(email, { redirectTo: back });
    if (x) setError(explain(x)); else setInfo("If that email has an account, a link to choose a new password is on its way.");
  };
  const google = async () => { const { error: x } = await db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: back } }); if (x) setError(explain(x)); };
  const word = { in: "Sign in", new: "Create account", phone: "Send the code", code: "Sign in" }[way];
  return (
    <div className="narrow">
      <h1>{titles[way]}</h1>
      <p className="lead">See your orders, return a piece, and keep your addresses and saved pieces on every device. You can also order without an account.</p>
      <form className="stack" onSubmit={submit}>
        {way === "new" && <Field label="Your name" {...set("name")} autoComplete="name" maxLength={100} required />}
        {(way === "in" || way === "new") && <><Field label="Email" {...set("email")} type="email" autoComplete="username" required /><Field label="Password" {...set("password")} type="password" autoComplete={way === "in" ? "current-password" : "new-password"} required /></>}
        {way === "phone" && <Field label="Mobile number" {...set("phone")} type="tel" inputMode="tel" autoComplete="tel" required />}
        {way === "code" && <Field label="6-digit code" {...set("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required />}
        {error && <p className="error" role="alert">{error}</p>}
        <p role="status">{info}</p>
        <button className="btn" disabled={busy}>{busy ? "One moment…" : word}</button>
        {on.google && way !== "code" && <button type="button" className="btn btn-line" onClick={google}>Continue with Google</button>}
      </form>
      <p className="sign-more">
        {way !== "in" && <button type="button" className="textbtn" onClick={() => go("in")}>{way === "new" ? "I have an account" : "Use email and password"}</button>}
        {way === "in" && <><button type="button" className="textbtn" onClick={() => go("new")}>Create an account</button><button type="button" className="textbtn" onClick={forgot}>I forgot my password</button></>}
        {on.phone && way !== "phone" && <button type="button" className="textbtn" onClick={() => go("phone")}>{way === "code" ? "Send a new code" : "Use my mobile number"}</button>}
      </p>
    </div>
  );
}

export function NewPassword({ db, done }: { db: SupabaseClient; done: () => void }) {
  const [password, setPassword] = useState(""), [error, setError] = useState("");
  const submit = async (e: FormEvent) => { e.preventDefault(); if (password.length < 8) return setError("Use at least 8 characters."); const { error: x } = await db.auth.updateUser({ password }); if (x) setError(explain(x)); else done(); };
  return <div className="narrow"><h1>Choose a new password</h1><form className="stack" onSubmit={submit}><Field id="new-password" label="New password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />{error && <p className="error" role="alert">{error}</p>}<button className="btn">Save password</button></form></div>;
}
