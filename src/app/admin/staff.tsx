"use client";
import type { FormEvent } from "react";
import { call, db, say, type Role } from "./db";
import { Status } from "./status";
import { useWork } from "./use-work";

type Person = { id: string; email: string; role: Role; you: boolean };
const roles: Record<Role, [string, string]> = {
  owner: ["Owner", "Everything, including staff, delivery charges and payment."], manager: ["Manager", "Products, stock, orders, refunds, customers, reviews, coupons, the shop message and sales figures."],
  support: ["Support", "Sees orders, can cancel them, answers returns, customers, reviews and questions."], warehouse: ["Warehouse", "Packs, sends and receives parcels, and changes stock."],
};
const load = async () => { const { data, error } = await db.rpc("list_staff"); if (error) throw error; return data as Person[]; };

export function Staff() {
  const { data, msg, busy, run } = useWork(load), names = Object.keys(roles) as Role[];
  const pick = (id: string, label: string, value: Role, change?: (r: Role) => void) => <select id={id} name="role" aria-label={label} {...(change ? { value, disabled: busy, onChange: (e) => change(e.target.value as Role) } : { defaultValue: value })}>{names.map((r) => <option key={r} value={r}>{roles[r][0]}</option>)}</select>;
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form), email = String(f.get("email")).trim(), role = f.get("role") as Role;
    void run(async () => { if (!/^\S+@\S+\.\S+$/.test(email)) throw say("Enter their email address."); if (data?.some((p) => p.email.toLowerCase() === email.toLowerCase())) throw say("They are already in the list. Change their role there."); await call("set_staff", { p_email: email, p_role: role }); form.reset(); return `${email} is now ${role === "owner" ? "an owner" : role === "manager" ? "a manager" : `in ${role}`}.`; });
  };
  return (
    <>
      <h1>Staff</h1>
      <Status msg={msg} />
      {!data ? !msg && <p className="muted">Loading staff…</p> : <>
        <ul className="adm-rows wide-rows">{data.map((p) => <li key={p.id} aria-label={p.email}><span>{p.email}{p.you && <span className="muted"> you</span>}</span><span className="adm-save">{pick(`role-${p.id}`, `Role of ${p.email}`, p.role, (r) => { if (p.you && !confirm("Change your own role? You may lose access to this page.")) return; void run(async () => { await call("set_staff", { p_email: p.email, p_role: r }); return `${p.email}: ${roles[r][0].toLowerCase()}.`; }); })}
          <button type="button" className="textbtn" disabled={busy} aria-label={`Remove ${p.email}`} onClick={() => { if (confirm(`Take away the admin access of ${p.email}? Their customer account stays.`)) void run(async () => { await call("set_staff", { p_email: p.email, p_role: null }); return `${p.email} no longer has admin access.`; }); }}>Remove</button></span></li>)}</ul>
        <form className="adm-form stack" onSubmit={add} noValidate><h2>Add someone</h2><p className="lead">They first create an account on this site and confirm their email. Then they sign in at /admin with the same email and password.</p>
          <div className="fields"><div className="field"><label htmlFor="email">Their email</label><input id="email" name="email" type="email" autoComplete="off" /></div><div className="field"><label htmlFor="role">Role</label>{pick("role", "Role", "warehouse")}</div></div><div><button className="btn" disabled={busy}>Add to staff</button></div></form>
        <dl className="facts adm-form">{names.map((r) => <div key={r}><dt>{roles[r][0]}</dt><dd>{roles[r][1]}</dd></div>)}</dl>
      </>}
    </>
  );
}
