"use client";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import Link from "next/link";
import { useEffect, useState } from "react";
import { account, explain } from "@/lib/account";
import { Addresses } from "./addresses";
import { Orders } from "./orders";
import { Details } from "./details";
import { NewPassword, SignIn } from "./sign-in";

const tabs = ["Orders", "Addresses", "Your details"] as const;

export function Account() {
  const [db, setDb] = useState<SupabaseClient>(), [user, setUser] = useState<User | null>(), [recovery, setRecovery] = useState(false), [tab, setTab] = useState<(typeof tabs)[number]>("Orders"), [error, setError] = useState("");
  useEffect(() => {
    let stop = () => {}, over = false;
    account().then((c) => {
      if (over) return;
      const { data } = c.auth.onAuthStateChange((event, session) => { if (event === "PASSWORD_RECOVERY") setRecovery(true); setUser((old) => (session ? (old?.id === session.user.id && event === "TOKEN_REFRESHED" ? old : session.user) : null)); });
      stop = () => data.subscription.unsubscribe(); setDb(c);
    }).catch((e) => setError(explain(e)));
    // A link from an email that is too old comes back with a reason in the address.
    if (/error_code=/.test(location.hash)) { setError("That link is too old or was already used. Sign in, or ask for a new one."); history.replaceState(null, "", location.pathname); }
    return () => { over = true; stop(); };
  }, []);
  const alert = error && <p className="error" role="alert">{error}</p>;
  if (!db || user === undefined) return <><h1>Your account</h1>{alert || <p className="muted">Opening your account…</p>}</>;
  if (user && recovery) return <NewPassword db={db} done={() => setRecovery(false)} />;
  if (!user) return <><SignIn db={db} />{alert}</>;
  return (
    <>
      <h1>Your account</h1>
      <nav className="chips acc-tabs" aria-label="Your account">{tabs.map((t) => <button key={t} type="button" aria-current={t === tab ? "page" : undefined} onClick={() => setTab(t)}>{t}</button>)}<Link href="/saved">Saved pieces</Link></nav>
      {tab === "Orders" ? <Orders db={db} /> : tab === "Addresses" ? <Addresses db={db} /> : <Details db={db} user={user} />}
      <p className="muted adm-who">Signed in as {user.email || `+${user.phone}`}. <button type="button" className="textbtn" onClick={() => db.auth.signOut({ scope: "local" })}>Sign out</button></p>
    </>
  );
}
