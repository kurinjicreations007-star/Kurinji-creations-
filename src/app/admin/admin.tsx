"use client";
import { useEffect, useState } from "react";
import { Lines } from "@/components/icons";
import { Coupons } from "./coupons";
import { Customers } from "./customers";
import { can, db, explain, type Perm, type Role } from "./db";
import { Details } from "./details";
import { Health } from "./health";
import { Message } from "./message";
import { Orders } from "./orders";
import { Overview } from "./overview";
import { Products } from "./products";
import { Reviews } from "./reviews";
import { Settings, type Keys } from "./settings";
import { NewPassword, SignIn } from "./sign-in";
import { Staff } from "./staff";
import { Stock } from "./stock";

const tabs = { Overview: "reports", Orders: "orders", Products: "catalogue", Stock: "stock", Customers: "care", Reviews: "care", Coupons: "catalogue", "Shop message": "catalogue", "Delivery and payment": "finance", "Shop details": "finance", Staff: "team", "Shop health": "team" } as const satisfies Record<string, Perm>;
export type Tab = keyof typeof tabs;

export function Admin({ keys }: { keys: Keys }) {
  const [who, setWho] = useState<string | null>(), [recovery, setRecovery] = useState(false), [role, setRole] = useState<Role | null>(), [error, setError] = useState(""), [open, setOpen] = useState<{ tab: Tab; find?: string }>(), [menu, setMenu] = useState(false);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setWho(session?.user.email ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    setRole(undefined); setError(""); setOpen(undefined);
    if (who) void db.from("store_admins").select("role").limit(1).then(({ data, error: e }) => { if (e) setError(explain(e)); else setRole((data[0]?.role as Role) ?? null); });
  }, [who]);
  if (who && recovery) return <NewPassword done={() => setRecovery(false)} />;
  if (who === null) return <SignIn />;
  if (error) return <><h1>Manage the shop</h1><p className="error" role="alert">{error}</p></>;
  if (who === undefined || role === undefined) return <><h1>Manage the shop</h1><p className="muted">Checking your sign-in…</p></>;
  const out = <button type="button" className="textbtn" onClick={() => db.auth.signOut({ scope: "local" })}>Sign out</button>;
  if (!role) return <><h1>No admin access</h1><p className="lead">{who} is signed in but is not an admin of this shop.</p>{out}</>;
  const mine = (Object.keys(tabs) as Tab[]).filter((t) => can(role, tabs[t])), tab = open?.tab ?? mine[0], go = (t: Tab, find?: string) => { setOpen({ tab: t, find }); window.scrollTo(0, 0); };
  return (
    <div className="adm">
      <div className="adm-side">
        <button type="button" className="btn btn-line adm-menu" aria-expanded={menu} aria-controls="adm-tabs" onClick={() => setMenu(!menu)}><Lines />Admin screens</button>
        <nav id="adm-tabs" className={menu ? "adm-tabs open" : "adm-tabs"} aria-label="Manage">{mine.map((t) => <button key={t} type="button" aria-current={t === tab ? "page" : undefined} onClick={() => { setMenu(false); go(t); }}>{t}</button>)}</nav>
      </div>
      <div className="adm-body">
      {{
        Overview: () => <Overview go={go} />, Orders: () => <Orders key={open?.find} role={role} find={open?.find} courier={keys.courier} />, Products: () => <Products />, Stock: () => <Stock />, Customers: () => <Customers go={go} />,
        Reviews: () => <Reviews />, Coupons: () => <Coupons />, "Shop message": () => <Message />, "Delivery and payment": () => <Settings keys={keys} />, "Shop details": () => <Details keys={keys} />, Staff: () => <Staff />, "Shop health": () => <Health keys={keys} />,
      }[tab]()}
      <p className="muted adm-who">Signed in as {who}. {out}</p>
      </div>
    </div>
  );
}
