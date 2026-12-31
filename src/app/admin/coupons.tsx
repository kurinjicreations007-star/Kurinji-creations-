"use client";
import { useEffect, useState, type FormEvent } from "react";
import { rupees } from "@/data/shop";
import { db, explain, must } from "./db";
import { amount } from "./settings";

type Coupon = { id: string; code: string; discount_type: "percent" | "fixed"; discount_value: number; min_order_paise: number; max_discount_paise: number | null; usage_limit: number | null; usage_count: number; ends_at: string | null; is_active: boolean; first_order_only: boolean; per_customer_limit: number | null };
const say = (m: string) => ({ code: "P0001", message: m });
const about = (c: Coupon) => [
  c.discount_type === "percent" ? `${c.discount_value}% off` : `${rupees(c.discount_value / 100)} off`, c.max_discount_paise && `at most ${rupees(c.max_discount_paise / 100)}`, c.min_order_paise > 0 && `on orders from ${rupees(c.min_order_paise / 100)}`,
  c.first_order_only && "first order only", c.per_customer_limit && `${c.per_customer_limit} per customer`, c.ends_at && `until ${new Date(c.ends_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}`, `used ${c.usage_count}${c.usage_limit ? ` of ${c.usage_limit}` : ""} times`,
].filter(Boolean).join(", ");

export function Coupons() {
  const [list, setList] = useState<Coupon[]>(), [kind, setKind] = useState("percent"), [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  const read = async () => { const { data, error } = await db.from("promo_codes").select("*").order("created_at", { ascending: false }); if (error) throw error; setList(data as Coupon[]); };
  useEffect(() => { read().catch((e) => setMsg({ text: explain(e), bad: true })); }, []);
  const run = async (job: () => Promise<string>) => { try { const text = await job(); await read(); setMsg({ text }); } catch (e) { setMsg({ text: (e as { code?: string }).code === "23505" ? "You already have a coupon with this code." : explain(e as Error), bad: true }); } };
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form), code = String(f.get("code")).trim().toUpperCase(), ends = String(f.get("ends"));
    void run(async () => {
      if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw say("Enter a code of 3 to 20 letters and numbers, without spaces.");
      const value = kind === "percent" ? Number(f.get("value")) : amount(f.get("value"), "Discount") ?? 0, limit = String(f.get("limit")).trim();
      if (!Number.isInteger(value) || value < 1 || (kind === "percent" && value > 90)) throw say(kind === "percent" ? "Enter a discount from 1 to 90 percent." : "Enter the discount in rupees.");
      if (limit && !/^[1-9]\d{0,5}$/.test(limit)) throw say("Enter how many times the code can be used, or leave it empty.");
      await must(db.from("promo_codes").insert({ code, discount_type: kind, discount_value: value, min_order_paise: amount(f.get("least"), "Smallest order") ?? 0, max_discount_paise: kind === "percent" ? amount(f.get("most"), "Largest discount") : null, usage_limit: limit ? Number(limit) : null, ends_at: ends ? `${ends}T23:59:59+05:30` : null, first_order_only: f.get("first") === "on", per_customer_limit: f.get("once") === "on" ? 1 : null }).select("id"));
      form.reset(); setKind("percent"); return `${code} works now.`;
    });
  };
  const field = (name: string, label: string, p: { type?: string } = {}) => <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} autoComplete="off" inputMode={name === "code" ? "text" : "numeric"} {...p} /></div>;
  return (
    <>
      <h1>Coupons</h1>
      <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>
      {!list ? !msg && <p className="muted">Loading coupons…</p> : !list.length ? <p className="lead">No coupons yet.</p> : <ul className="adm-rows">{list.map((c) => <li key={c.id}><span><strong>{c.code}</strong> {about(c)}</span><label className="adm-check"><input type="checkbox" checked={c.is_active} onChange={() => run(async () => { await must(db.from("promo_codes").update({ is_active: !c.is_active }).eq("id", c.id).select("id")); return `${c.code} is ${c.is_active ? "off" : "on"}.`; })} />{c.code} is on</label></li>)}</ul>}
      <form className="adm-form stack" onSubmit={add} noValidate><h2>Add a coupon</h2>
        <div className="fields">
          {field("code", "Code")}
          <div className="field"><label htmlFor="kind">Kind of discount</label><select id="kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="percent">Percent off</option><option value="fixed">Rupees off</option></select></div>
          {field("value", kind === "percent" ? "Percent off" : "Rupees off")}
          {kind === "percent" && field("most", "Largest discount in rupees (optional)")}
          {field("least", "Smallest order in rupees (optional)")}{field("limit", "Total uses (optional)")}{field("ends", "Last day (optional)", { type: "date" })}
        </div>
        <div className="adm-ticks"><label className="adm-check"><input type="checkbox" name="once" defaultChecked />Once per customer</label><label className="adm-check"><input type="checkbox" name="first" />First order only</label></div>
        <div><button className="btn">Add coupon</button></div>
      </form>
    </>
  );
}
