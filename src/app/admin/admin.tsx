"use client";
import { useEffect, useState } from "react";
import { Coupons } from "./coupons";
import { db, explain } from "./db";
import { Orders } from "./orders";
import { Products } from "./products";
import { Settings, type Keys } from "./settings";
import { NewPassword, SignIn } from "./sign-in";

const tabs = ["Products", "Orders", "Delivery and payment", "Coupons"] as const;

export function Admin({ keys }: { keys: Keys }) {
  const [who, setWho] = useState<string | null>(), [recovery, setRecovery] = useState(false), [allowed, setAllowed] = useState<boolean>(), [error, setError] = useState(""), [tab, setTab] = useState<(typeof tabs)[number]>("Products");
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setWho(session?.user.email ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    setAllowed(undefined); setError("");
    if (who) void db.from("store_admins").select("user_id").limit(1).then(({ data, error: e }) => { if (e) setError(explain(e)); else setAllowed(data.length > 0); });
  }, [who]);
  if (who && recovery) return <NewPassword done={() => setRecovery(false)} />;
  if (who === null) return <SignIn />;
  if (error) return <><h1>Manage the shop</h1><p className="error" role="alert">{error}</p></>;
  if (who === undefined || allowed === undefined) return <><h1>Manage the shop</h1><p className="muted">Checking your sign-in…</p></>;
  const out = <button type="button" className="textbtn" onClick={() => db.auth.signOut({ scope: "local" })}>Sign out</button>;
  if (!allowed) return <><h1>No admin access</h1><p className="lead">{who} is signed in but is not an admin of this shop.</p>{out}</>;
  return (
    <>
      <nav className="chips adm-tabs" aria-label="Manage">{tabs.map((t) => <button key={t} type="button" aria-current={t === tab ? "page" : undefined} onClick={() => setTab(t)}>{t}</button>)}</nav>
      {tab === "Products" ? <Products /> : tab === "Orders" ? <Orders /> : tab === "Coupons" ? <Coupons /> : <Settings keys={keys} />}
      <p className="muted adm-who">Signed in as {who}. {out}</p>
    </>
  );
}
