"use client";
import { useEffect, useState, type FormEvent } from "react";
import { rupees } from "@/data/shop";
import { Qr } from "@/components/qr";
import { gstinOk } from "@/lib/invoice";
import { states } from "@/lib/order";
import { upiLink, upiOk, type Upi } from "@/lib/upi";
import { db, explain, must, refreshShop } from "./db";

export type Keys = { orders: boolean; online: boolean; email: boolean; whatsapp: boolean; courier: boolean; daily: boolean };
type Ship = { standard_paise: number | null; free_above_paise: number | null; express_paise: number | null };
type Cod = { enabled: boolean; fee_paise: number | null; max_order_paise: number | null };
type Business = { name: string; address: string; state: string; gstin: string };
type Pin = { prefix: string; min_days: number; max_days: number; cod: boolean; express: boolean; is_active: boolean; charge_paise: number | null };
const show = (p?: number | null) => (p == null ? "" : String(p / 100));
/** Whole rupees as paise, or null when left empty. */
export const amount = (v: FormDataEntryValue | null, name: string) => { const s = String(v ?? "").replace(/[,\s₹]/g, ""); if (!s) return null; if (!/^\d{1,7}$/.test(s)) throw { code: "P0001", message: `${name}: enter whole rupees, for example 60.` }; return Number(s) * 100; };

export function Settings({ keys }: { keys: Keys }) {
  const [ship, setShip] = useState<Ship>(), [cod, setCod] = useState<Cod>(), [upi, setUpi] = useState<Upi>(), [biz, setBiz] = useState<Business>(), [pins, setPins] = useState<Pin[]>([]), [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  const read = async () => {
    const [s, p] = await Promise.all([db.from("store_settings").select("key,value").in("key", ["shipping", "cod", "upi", "business"]), db.from("serviceable_pincodes").select("*").order("prefix")]);
    if (s.error ?? p.error) throw s.error ?? p.error;
    setShip(s.data!.find((r) => r.key === "shipping")?.value); setCod(s.data!.find((r) => r.key === "cod")?.value); setUpi(s.data!.find((r) => r.key === "upi")?.value); setBiz(s.data!.find((r) => r.key === "business")?.value); setPins(p.data as Pin[]);
  };
  useEffect(() => { read().catch((e) => setMsg({ text: explain(e), bad: true })); }, []);
  const run = async (job: () => Promise<string>) => { try { const text = await job(); await read(); setMsg({ text: (await refreshShop()) ? text : `${text} The shop will show it within five minutes.` }); } catch (e) { setMsg({ text: explain(e as Error), bad: true }); } };
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    void run(async () => {
      const at = new Date().toISOString(), write = (key: string, value: object) => must(db.from("store_settings").update({ value, updated_at: at }).eq("key", key).select("key"));
      const s = { ...ship, standard_paise: amount(f.get("standard"), "Delivery charge") ?? 0, free_above_paise: amount(f.get("free"), "Free delivery"), express_paise: amount(f.get("express"), "Express delivery") };
      const c = { ...cod, enabled: f.get("cod") === "on", fee_paise: amount(f.get("fee"), "Cash on delivery fee") ?? 0, max_order_paise: amount(f.get("max"), "Largest order") ?? 0 };
      if (c.enabled && !c.max_order_paise) throw { code: "P0001", message: "Enter the largest order you accept with cash on delivery." };
      const u = { enabled: f.get("upi") === "on", id: String(f.get("upiid") ?? "").trim(), name: String(f.get("upiname") ?? "").trim() };
      if (u.id && !upiOk(u.id)) throw { code: "P0001", message: "That is not a UPI ID. It looks like name@bank, without spaces." };
      if (u.enabled && (!u.id || u.name.length < 2)) throw { code: "P0001", message: "Enter your UPI ID and the name on that account." };
      await write("shipping", s); await write("cod", c); if (upi) await write("upi", u); return u.enabled && u.id !== upi?.id ? "Saved. Now scan the code below to check that it is your account." : "Saved.";
    });
  };
  const saveBiz = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "").trim(), value = { name: v("bizname"), address: v("bizaddress"), state: v("bizstate"), gstin: v("gstin").toUpperCase() };
    void run(async () => {
      if (value.name.length < 2) throw { code: "P0001", message: "Enter the name for your invoices." };
      if (value.gstin && !gstinOk(value.gstin)) throw { code: "P0001", message: "A GSTIN has 15 letters and digits, for example 33ABCDE1234F1Z5. Leave it empty if you do not have one." };
      await must(db.from("store_settings").update({ value, updated_at: new Date().toISOString() }).eq("key", "business").select("key")); return "Invoice details saved.";
    });
  };
  const addPin = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form), prefix = String(f.get("prefix")).trim(), min = Number(f.get("least")), max = Number(f.get("most"));
    void run(async () => {
      if (!/^[1-9]\d{0,5}$/.test(prefix)) throw { code: "P0001", message: "Enter a PIN code, or its first digits." };
      if (!(Number.isInteger(min) && Number.isInteger(max) && min >= 0 && max >= min && max <= 90)) throw { code: "P0001", message: "Enter the fewest and the most days delivery takes." };
      await must(db.from("serviceable_pincodes").upsert({ prefix, min_days: min, max_days: max, cod: f.get("cod") === "on", express: f.get("express") === "on", is_active: f.get("deliver") === "on", charge_paise: amount(f.get("charge"), "Delivery charge here") }).select("prefix"));
      form.reset(); return `PIN codes starting ${prefix} are saved.`;
    });
  };
  const field = (name: string, label: string, value: string, note?: string) => <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} inputMode="numeric" defaultValue={value} aria-describedby={note ? `${name}-n` : undefined} />{note && <p className="muted" id={`${name}-n`}>{note}</p>}</div>;
  return (
    <>
      <h1>Delivery and payment</h1>
      <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>
      <p className="lead">{!keys.orders ? "Orders go through WhatsApp for now. To take orders on the site, add SUPABASE_SERVICE_ROLE_KEY in Vercel, then turn on a way to pay." : keys.online ? "Online payment through Razorpay is on." : "Online payment is off. To turn it on, add the Razorpay keys in Vercel."}</p>
      {ship && cod && <form className="adm-form stack" onSubmit={save} noValidate>
        <fieldset className="adm-group"><legend>Delivery charge</legend><div className="fields">
          {field("standard", "Delivery charge in rupees", show(ship.standard_paise), "0 means delivery is free.")}
          {field("free", "Free delivery from, in rupees", show(ship.free_above_paise), "Leave empty if there is no such offer.")}
          {field("express", "Express delivery in rupees", show(ship.express_paise), "Leave empty if you do not offer it.")}
        </div></fieldset>
        <fieldset className="adm-group"><legend>Cash on delivery</legend>
          <label className="adm-check"><input type="checkbox" name="cod" defaultChecked={cod.enabled} />Accept cash on delivery</label>
          <div className="fields">{field("fee", "Extra fee in rupees", show(cod.fee_paise))}{field("max", "Largest order in rupees", show(cod.max_order_paise), "Bigger orders must be paid online.")}</div></fieldset>
        {upi && <fieldset className="adm-group"><legend>UPI QR code</legend>
          <p className="muted">Customers pay straight into your account and enter the payment number. You look for the money and confirm each order under Orders.</p>
          <label className="adm-check"><input type="checkbox" name="upi" defaultChecked={upi.enabled} />Accept payment by UPI QR code</label>
          <div className="fields"><div className="field"><label htmlFor="upiid">Your UPI ID</label><input id="upiid" name="upiid" maxLength={320} autoCapitalize="none" autoComplete="off" spellCheck={false} defaultValue={upi.id} aria-describedby="upiid-n" /><p className="muted" id="upiid-n">For example name@okaxis. Customers see it when they pay.</p></div>
            <div className="field"><label htmlFor="upiname">Name on that account</label><input id="upiname" name="upiname" maxLength={80} autoComplete="off" defaultValue={upi.name} /></div></div>
          {upiOk(upi.id) && <div className="upi-check"><Qr text={upiLink(upi)} label={`QR code for ${upi.id}`} /><p>Scan this with a phone. Your own name must appear. If another name appears, the UPI ID is wrong and the money would go to someone else.</p></div>}</fieldset>}
        <div className="adm-save"><button className="btn">Save</button></div>
      </form>}
      {biz && <form className="adm-form stack" onSubmit={saveBiz} noValidate>
        <h2>Your details on invoices</h2><p className="lead">An invoice is made when you mark an order as sent, and keeps the details of that day.{!biz.address && " Add your address before you send the first order."}</p>
        <div className="fields">
          <div className="field"><label htmlFor="bizname">Business name</label><input id="bizname" name="bizname" maxLength={100} defaultValue={biz.name} /></div>
          <div className="field"><label htmlFor="gstin">GSTIN (optional)</label><input id="gstin" name="gstin" maxLength={15} autoCapitalize="characters" defaultValue={biz.gstin} aria-describedby="gstin-n" /><p className="muted" id="gstin-n">Without it, invoices show no tax.</p></div>
          <div className="field wide"><label htmlFor="bizaddress">Business address</label><textarea id="bizaddress" name="bizaddress" rows={3} maxLength={300} defaultValue={biz.address} /></div>
          <div className="field"><label htmlFor="bizstate">Business state</label><select id="bizstate" name="bizstate" defaultValue={biz.state}>{states.map((s) => <option key={s}>{s}</option>)}</select></div>
        </div>
        <div><button className="btn btn-line">Save invoice details</button></div>
      </form>}
      <section className="adm-form"><h2>PIN codes you deliver to</h2>
        <p className="lead">{pins.length ? "Customers outside this list cannot order. The longest match counts, so 600 can differ from 6." : "The list is empty, so you deliver everywhere in India and no dates are shown. Once you add one, only the PIN codes in the list can order."}</p>
        {pins.length > 0 && <ul className="adm-rows">{pins.map((p) => <li key={p.prefix}><span><strong>{p.prefix}{p.prefix.length < 6 && "…"}</strong> {p.is_active ? `${p.min_days} to ${p.max_days} days${p.cod ? ", cash on delivery" : ""}${p.express ? ", express" : ""}${p.charge_paise === null ? "" : p.charge_paise ? `, delivery ${rupees(p.charge_paise / 100)}` : ", free delivery"}` : "no delivery"}</span><button type="button" className="textbtn" aria-label={`Remove PIN ${p.prefix}`} onClick={() => run(async () => { await must(db.from("serviceable_pincodes").delete().eq("prefix", p.prefix).select("prefix")); return `PIN codes starting ${p.prefix} are removed.`; })}>Remove</button></li>)}</ul>}
        <form className="stack" onSubmit={addPin} noValidate>
          <div className="fields">{field("prefix", "PIN code or its first digits", "", "600 covers all of Chennai. 6 covers Tamil Nadu and Kerala.")}{field("charge", "Delivery charge here (optional)", "", "Leave empty to use the charge above.")}{field("least", "Fewest days", "")}{field("most", "Most days", "")}</div>
          <div className="adm-ticks"><label className="adm-check"><input type="checkbox" name="deliver" defaultChecked />We deliver here</label><label className="adm-check"><input type="checkbox" name="cod" defaultChecked />Cash on delivery</label><label className="adm-check"><input type="checkbox" name="express" />Express</label></div>
          <div><button className="btn btn-line">Add PIN codes</button></div>
        </form>
      </section>
    </>
  );
}
