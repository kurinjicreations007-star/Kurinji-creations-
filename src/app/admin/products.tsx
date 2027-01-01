"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { rupees } from "@/data/shop";
import { changeStock, deleteRow, explain, isShown, listAll, refreshShop, showing, updateRow, type Category, type Row } from "./db";
import { Editor } from "./editor";
import { Spreadsheet } from "./spreadsheet";
import { Types } from "./types";

export function Products() {
  const [rows, setRows] = useState<Row[]>(), [cats, setCats] = useState<Category[]>([]), [find, setFind] = useState(""), [editing, setEditing] = useState<Row | "new">(), [side, setSide] = useState<"sheet" | "types">(), [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  const read = async () => { const all = await listAll(); setRows(all.rows); setCats(all.categories); };
  const load = () => read().catch((e) => setMsg({ text: explain(e), bad: true }));
  useEffect(() => { void load(); }, []);
  const saved = async (text: string) => { const now = await refreshShop(); setMsg({ text: now ? text : `${text} The shop will show it within five minutes.` }); };
  const run = async (job: () => Promise<string>) => { try { const text = await job(); await read(); await saved(text); } catch (e) { setMsg({ text: explain(e as Error), bad: true }); } };

  if (editing) return <Editor row={editing === "new" ? undefined : editing} categories={cats} close={() => setEditing(undefined)}
    done={async (text) => { setEditing(undefined); window.scrollTo(0, 0); await run(async () => text); }} />;
  const back = async (text?: string) => { setSide(undefined); window.scrollTo(0, 0); await read().catch(() => undefined); if (text) await saved(text); };
  if (side === "sheet" && rows) return <Spreadsheet rows={rows} categories={cats} back={back} />;
  if (side === "types") return <Types back={back} />;
  return (
    <>
      <div className="adm-head"><h1>Manage products</h1><button type="button" className="btn" onClick={() => { setMsg(undefined); setEditing("new"); }}>Add a product</button></div>
      <p className="adm-adds"><button type="button" className="textbtn" disabled={!rows} onClick={() => { setMsg(undefined); setSide("sheet"); }}>Add or change many with a spreadsheet</button><button type="button" className="textbtn" onClick={() => { setMsg(undefined); setSide("types"); }}>Types of product</button></p>
      <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>
      {!rows ? !msg && <p className="muted">Loading products…</p> : !rows.length ? <p className="lead">No products yet. Add your first one.</p> : (
        <><label className="adm-find">Find a product<input type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
        <ul className="adm-list">{rows.filter((r) => r.name.toLowerCase().includes(find.trim().toLowerCase())).map((r) => { const c = cats.find((x) => x.id === r.category_id), shown = isShown(r), choices = r.product_variants.length, price = r.price_paise / 100; return (
          <li key={r.id}>
            <span className="adm-pic">{r.product_images[0] && <img src={r.product_images[0].image_url} alt="" loading="lazy" />}</span>
            <div className="adm-name"><h2>{r.name}</h2><p className="muted">{c ? c.name : "No type"}{r.is_sample && ", sample"}{r.stock_quantity > 0 && r.stock_quantity <= r.low_stock_threshold && ", stock is low"}</p></div>
            <div className="adm-numbers">
              <Quick key={`p${price}`} id={`price-${r.id}`} label={`Price of ${r.name} in rupees`} word="₹" value={price} min={1} max={1000000} save={(n) => run(async () => { await updateRow(r.id, { price_paise: n * 100, ...(r.compare_at_price_paise && r.compare_at_price_paise < n * 100 && { compare_at_price_paise: null }) }); return `${r.name} now costs ${rupees(n)}.`; })} />
              {choices ? <p className="adm-stock">Stock {r.stock_quantity}<span className="muted"> in {choices} {choices === 1 ? "choice" : "choices"}</span></p>
                : <Quick key={`s${r.stock_quantity}`} id={`stock-${r.id}`} label={`Stock of ${r.name}`} word="Stock" value={r.stock_quantity} min={0} max={100000} save={(n) => run(async () => { await changeStock(r, n); return n ? `${r.name}: ${n} in stock.` : `${r.name} is sold out.`; })} />}
            </div>
            <div className="adm-checks"><label><input type="checkbox" checked={shown} disabled={!r.product_images.length} onChange={() => run(async () => { await updateRow(r.id, showing(r, !shown)); return shown ? `${r.name} is hidden from the shop.` : `${r.name} is in the shop.`; })} />In the shop</label></div>
            <div className="adm-tools">
              <button type="button" className="textbtn" aria-label={`Edit ${r.name}`} onClick={() => { setMsg(undefined); setEditing(r); window.scrollTo(0, 0); }}>Edit</button>
              {r !== rows[0] && <button type="button" className="textbtn" aria-label={`Show ${r.name} first`} onClick={() => run(async () => { await updateRow(r.id, { position: rows[0].position - 1 }); return `${r.name} is now first, and leads the home page.`; })}>Show first</button>}
              {shown && <Link className="textbtn" href={`/piece/${r.slug}`} prefetch={false} aria-label={`View ${r.name}`}>View</Link>}
              <button type="button" className="textbtn" aria-label={`Delete ${r.name}`} onClick={() => { if (confirm(`Delete ${r.name} and its photos? This cannot be undone.`)) void run(async () => { await deleteRow(r); return `${r.name} is deleted.`; }); }}>Delete</button>
            </div>
          </li>
        ); })}</ul></>
      )}
    </>
  );
}

/** A number that can be changed in the list, with a Save button once it differs. */
function Quick({ id, label, word, value, min, max, save }: { id: string; label: string; word: string; value: number; min: number; max: number; save: (n: number) => Promise<void> }) {
  const [v, setV] = useState(String(value)), [busy, setBusy] = useState(false), n = Number(v), ok = /^\d+$/.test(v) && n >= min && n <= max;
  const submit = async (e: FormEvent) => { e.preventDefault(); if (!ok || n === value) return; setBusy(true); await save(n); setBusy(false); };
  return (
    <form className="adm-price" onSubmit={submit}>
      <label htmlFor={id}><span className="sr">{label}</span><span aria-hidden="true">{word}</span></label>
      <input id={id} inputMode="numeric" value={v} aria-invalid={!ok} onChange={(e) => setV(e.target.value.replace(/[,\s₹]/g, ""))} />
      {v !== String(value) && <button className="btn" disabled={!ok || busy}>{busy ? "Saving…" : "Save"}</button>}
    </form>
  );
}
