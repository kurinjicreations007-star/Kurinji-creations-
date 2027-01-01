"use client";
import { useState, type FormEvent } from "react";
import { call, db, listAll, say, type Row } from "./db";
import { Status } from "./status";
import { useWork } from "./use-work";

type Log = { id: number; product_name: string; adjustment: number; new_stock: number; reason: string; created_at: string };
type Line = { key: string; row: Row; variant: string | null; name: string; left: number };
const reasons = ["New stock arrived", "Counted again", "Damaged or lost", "Sold somewhere else"];
const load = async () => {
  const [all, logs] = await Promise.all([listAll(), db.from("store_inventory_logs").select("id,product_name,adjustment,new_stock,reason,created_at").order("id", { ascending: false }).limit(60)]);
  if (logs.error) throw logs.error;
  return { logs: logs.data as Log[], lines: all.rows.flatMap((row): Line[] => row.product_variants.length ? row.product_variants.map((v) => ({ key: v.id, row, variant: v.id, name: `${row.name}, ${[v.colour, v.size].filter(Boolean).join(", ")}`, left: v.stock_quantity })) : [{ key: row.id, row, variant: null, name: row.name, left: row.stock_quantity }]) };
};
const low = (l: Line) => l.left <= l.row.low_stock_threshold;

export function Stock() {
  const { data, msg, busy, run } = useWork(load, true), [find, setFind] = useState(""), [onlyLow, setOnlyLow] = useState(false), [open, setOpen] = useState("");
  const shown = (data?.lines ?? []).filter((l) => (!onlyLow || low(l)) && l.name.toLowerCase().includes(find.trim().toLowerCase())).sort((a, b) => a.left - b.left || a.name.localeCompare(b.name));
  const change = (l: Line) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), by = String(f.get("by")).trim(), take = f.get("way") === "out";
    void run(async () => { if (!/^[1-9]\d{0,4}$/.test(by)) throw say("Enter how many, for example 5."); await call("adjust_stock", { p_product: l.row.id, p_variant: l.variant, p_delta: take ? -Number(by) : Number(by), p_reason: String(f.get("why")) }); setOpen(""); return `${l.name}: ${take ? l.left - Number(by) : l.left + Number(by)} in stock.`; });
  };
  return (
    <>
      <h1>Stock</h1>
      <Status msg={msg} />
      {!data ? !msg && <p className="muted">Counting…</p> : <>
        <label className="adm-find">Find a piece<input type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
        <label className="adm-check"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />Only what is low or sold out ({data.lines.filter(low).length})</label>
        {shown.length ? <ul className="adm-rows wide-rows">{shown.map((l) => <li key={l.key} aria-label={l.name}><span>{l.name}</span><span className="adm-save"><span>{l.left ? `${l.left} in stock` : "Sold out"}{l.left > 0 && low(l) && ", low"}</span><button type="button" className="textbtn" aria-expanded={open === l.key} aria-label={`Change the stock of ${l.name}`} onClick={() => setOpen(open === l.key ? "" : l.key)}>Change</button></span>
          {open === l.key && <form className="adm-move" onSubmit={change(l)} noValidate>
            <div className="field"><label htmlFor="way">Add or take away</label><select id="way" name="way"><option value="in">Add</option><option value="out">Take away</option></select></div><div className="field"><label htmlFor="by">How many</label><input id="by" name="by" inputMode="numeric" autoComplete="off" autoFocus /></div>
            <div className="field"><label htmlFor="why">Why</label><select id="why" name="why">{reasons.map((r) => <option key={r}>{r}</option>)}</select></div><button className="btn" disabled={busy}>Save</button></form>}</li>)}</ul> : <p className="lead">Nothing here.</p>}
        <section aria-labelledby="log-h"><h2 id="log-h" className="step">Latest changes</h2><ul className="adm-rows wide-rows">{data.logs.map((g) => <li key={g.id}><span>{g.product_name}<span className="muted"> {g.reason}, {new Date(g.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span></span><span>{g.adjustment > 0 ? "+" : "−"}{Math.abs(g.adjustment)}, now {g.new_stock}</span></li>)}</ul></section>
      </>}
    </>
  );
}
