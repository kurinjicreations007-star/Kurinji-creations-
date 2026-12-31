"use client";
import { useState, type FormEvent } from "react";
import { db } from "./db";

const say = (e: { code?: string; message: string }) => e.code === "invalid_credentials" ? "That email or password is not right." : /rate limit/i.test(e.message) ? "Too many tries. Wait a few minutes, then try again." : /fetch/i.test(e.message) ? "No connection. Check your internet and try again." : e.message;

export function SignIn() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [error, setError] = useState(""), [info, setInfo] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(""); setInfo("");
    const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false); if (error) setError(say(error));
  };
  const forgot = async () => {
    setError(""); setInfo("");
    if (!email.includes("@")) { setError("Enter your email first, then ask for the link."); return; }
    const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/admin` });
    if (error) setError(say(error)); else setInfo("If that email has an account, a link to choose a new password is on its way.");
  };
  return (
    <div className="narrow">
      <h1>Admin sign-in</h1>
      <form className="stack" onSubmit={submit}>
        <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {error && <p className="error" role="alert">{error}</p>}
        <p role="status">{info}</p>
        <button className="btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <button type="button" className="textbtn" onClick={forgot}>I forgot my password</button>
    </div>
  );
}

export function NewPassword({ done }: { done: () => void }) {
  const [password, setPassword] = useState(""), [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 10) { setError("Use at least 10 characters."); return; }
    const { error } = await db.auth.updateUser({ password });
    if (error) setError(say(error)); else done();
  };
  return (
    <div className="narrow">
      <h1>Choose a new password</h1>
      <form className="stack" onSubmit={submit}>
        <div className="field"><label htmlFor="new-password">New password</label><input id="new-password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn">Save password</button>
      </form>
    </div>
  );
}
