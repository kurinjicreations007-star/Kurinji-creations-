"use client";
import { useEffect, useState, type FormEvent } from "react";
import type { Business, Contact, Tracking } from "@/lib/contact";
import { templates } from "@/lib/message-text";
import { db, explain, must, refreshShop, say, type Said } from "./db";
import type { Keys } from "./settings";

const list = (w: string[]) => (w.length > 1 ? `${w.slice(0, -1).join(", ")} and ${w.at(-1)}` : w[0]);
/** What the policy pages say about the shop, and which outside services are connected. */
export function Details({ keys }: { keys: Keys }) {
  const [c, setC] = useState<Contact>(), [t, setT] = useState<Tracking>(), [biz, setBiz] = useState<Business>(), [msg, setMsg] = useState<Said>(), [at, setAt] = useState("");
  const read = async () => {
    const { data, error } = await db.from("store_settings").select("key,value").in("key", ["contact", "tracking", "business"]); if (error) throw error;
    const of = (k: string) => data.find((r) => r.key === k)?.value; setC(of("contact")); setT(of("tracking")); setBiz(of("business"));
  };
  useEffect(() => { setAt(location.origin); read().catch((e) => setMsg({ text: explain(e), bad: true })); }, []);
  const save = async (key: string, value: object, text: string) => {
    try { await must(db.from("store_settings").update({ value, updated_at: new Date().toISOString() }).eq("key", key).select("key")); await read(); setMsg({ text: (await refreshShop()) ? text : `${text} The shop will show it within five minutes.` }); } catch (e) { setMsg({ text: explain(e as Error), bad: true }); }
    window.scrollTo(0, 0);
  };
  const bad = (text: string) => { setMsg({ text: explain(say(text)), bad: true }); window.scrollTo(0, 0); };
  const saveContact = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "").trim(), days = v("refund_days");
    if (v("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email"))) return bad("Check the email address.");
    if (days && !(/^\d{1,2}$/.test(days) && Number(days) > 0)) return bad("Refund within: enter a number of days, for example 7.");
    if (v("officer") && !v("officer_contact") && !v("email")) return bad("Say how to reach the grievance officer.");
    void save("contact", { email: v("email"), phone: v("phone"), hours: v("hours"), officer: v("officer"), officer_title: v("officer_title"), officer_contact: v("officer_contact"), return_address: v("return_address"), return_postage: v("return_postage"), refund_days: days ? Number(days) : null }, "Saved. The policy pages show it now.");
  };
  const saveTracking = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), ga4 = String(f.get("ga4")).trim().toUpperCase(), pixel = String(f.get("pixel")).trim();
    if (ga4 && !/^G-[A-Z0-9]{4,20}$/.test(ga4)) return bad("A Google measurement ID looks like G-AB12CD34EF.");
    if (pixel && !/^\d{8,20}$/.test(pixel)) return bad("A Meta pixel ID has only digits, for example 123456789012345.");
    void save("tracking", { ga4, pixel }, ga4 || pixel ? "Saved. Visitors are asked before anything is counted." : "Saved. Nothing is sent to Google or Meta.");
  };
  if (!c || !t || !biz) return <><h1>Shop details</h1><p role="status" className={msg?.bad ? "adm-msg error" : "muted"}>{msg?.text ?? "Loading…"}</p></>;
  const missing = [!biz.address && "your business address (under Delivery and payment)", !c.email && "an email address", !c.phone && "a phone number", !c.officer && "a grievance officer", !c.return_postage && "who pays for returns", !c.refund_days && "how soon you refund"].filter((m): m is string => !!m);
  const field = (k: keyof Contact, label: string, note?: string, more: object = {}) => <div className="field"><label htmlFor={k}>{label}</label><input id={k} name={k} maxLength={120} defaultValue={String(c[k] ?? "")} aria-describedby={note ? `${k}-n` : undefined} {...more} />{note && <p className="muted" id={`${k}-n`}>{note}</p>}</div>;
  const link = (path: string, text: string) => <a href={path} target="_blank" rel="noopener noreferrer">{text}</a>;
  const row = (name: string, on: boolean, yes: string, no: string) => <li><span><strong>{name}</strong> {on ? yes : no}</span><span className={on ? undefined : "muted"}>{on ? "On" : "Off"}</span></li>;
  return (
    <>
      <h1>Shop details</h1>
      <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>
      <p className="lead">These details appear on your {link("/contact", "contact")}, {link("/shipping", "delivery")}, {link("/returns", "returns")}, {link("/terms", "terms")} and {link("/privacy", "privacy")} pages. Read those pages once, and have a lawyer check them.</p>
      {missing.length > 0 && <p className="notice">Online shops in India are expected to show these. Still missing: {list(missing)}.</p>}
      <form className="adm-form stack" onSubmit={saveContact} noValidate>
        <fieldset className="adm-group"><legend>Contact</legend><div className="fields">
          {field("email", "Email", "New orders and return requests are also sent here.", { type: "email" })}{field("phone", "Phone", undefined, { type: "tel" })}{field("hours", "Hours", undefined, { placeholder: "Monday to Saturday, 10 am to 6 pm" })}</div></fieldset>
        <fieldset className="adm-group"><legend>Grievance officer</legend><p className="muted">The person who answers complaints. It can be you. They must reply within 48 hours and settle a complaint within one month.</p><div className="fields">
          {field("officer", "Officer’s name")}{field("officer_title", "Their role", undefined, { placeholder: "Owner" })}{field("officer_contact", "Their email or phone", "Leave empty to use the email above.")}</div></fieldset>
        <fieldset className="adm-group"><legend>Returns</legend><div className="fields">
          <div className="field"><label htmlFor="return_postage">Who pays for sending a piece back?</label><select id="return_postage" name="return_postage" defaultValue={c.return_postage}><option value="">Not decided yet</option><option value="customer">The customer, unless we made a mistake</option><option value="shop">We do</option></select></div>
          {field("refund_days", "Refund within, in days", undefined, { inputMode: "numeric", maxLength: 2 })}
          <div className="field wide"><label htmlFor="return_address">Address for returns (optional)</label><textarea id="return_address" name="return_address" rows={2} maxLength={300} defaultValue={c.return_address} /></div></div></fieldset>
        <div className="adm-save"><button className="btn">Save details</button></div>
      </form>
      <form className="adm-form stack" onSubmit={saveTracking} noValidate>
        <h2>Visitor statistics</h2><p className="lead">Your overview already counts visits. Add these only if you use Google Analytics or advertise on Facebook and Instagram. Visitors are then asked for permission first.</p>
        <div className="fields"><div className="field"><label htmlFor="ga4">Google measurement ID</label><input id="ga4" name="ga4" maxLength={22} placeholder="G-AB12CD34EF" autoCapitalize="characters" defaultValue={t.ga4} /></div>
          <div className="field"><label htmlFor="pixel">Meta pixel ID</label><input id="pixel" name="pixel" maxLength={20} inputMode="numeric" defaultValue={t.pixel} /></div></div>
        <div><button className="btn btn-line">Save statistics</button></div>
      </form>
      <section className="adm-form"><h2>Product list for Google and Meta</h2><p className="lead">Give this address to Google Merchant Center and to Meta Commerce Manager. It holds every product on show except the samples, and keeps itself up to date.</p><p className="adm-copy"><a href="/feed.xml" target="_blank" rel="noopener noreferrer">{at}/feed.xml</a></p></section>
      <section className="adm-form"><h2>Connected services</h2>
        <ul className="adm-rows">
          {row("Email", keys.email, "Customers hear about their orders by email.", "Add RESEND_API_KEY and EMAIL_FROM in Vercel.")}
          {row("WhatsApp messages", keys.whatsapp, "Customers who tick the box get order news on WhatsApp.", "Add WHATSAPP_TOKEN and WHATSAPP_PHONE_ID in Vercel.")}
          {row("Shiprocket", keys.courier, "You can book a courier from a packed order.", "Add SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD and SHIPROCKET_PICKUP in Vercel.")}
          {row("Daily clean-up", keys.daily, "Runs each morning.", "Add CRON_SECRET in Vercel.")}
        </ul>
        <details className="adm-notes"><summary>WhatsApp templates to ask Meta for</summary><p>Create each one in WhatsApp Manager as a Utility template in English, with exactly this name and text.</p>{Object.values(templates).map((x) => <p key={x.name}><strong>{x.name}</strong><br />{x.text}</p>)}</details></section>
    </>
  );
}
