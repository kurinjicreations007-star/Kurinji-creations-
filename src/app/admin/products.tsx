"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { categoryName } from "@/data/shop";
import type { Row } from "@/lib/rows";
import { db, deleteRow, explain, listRows, refreshShop, updateRow } from "./db";
import { Editor } from "./editor";

export function Products({ who }: { who: string }) {
  const [rows, setRows] = useState<Row[]>(), [allowed, setAllowed] = useState(true), [editing, setEditing] = useState<Row | "new">(), [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  const load = async () => {
    try {
      const { data, error } = await db.from("store_admins").select("user_id").limit(1);
      if (error) throw error;
      setAllowed(data.length > 0);
      if (data.length) setRows(await listRows());
    } catch (e) { setMsg({ text: explain(e as Error), bad: true }); }
  };
  useEffect(() => { void load(); }, []);
  const saved = async (text: string) => { const now = await refreshShop(); setMsg({ text: now ? text : `${text} The shop will show it within five minutes.` }); };
  const run = async (job: () => Promise<string>) => { try { const text = await job(); setRows(await listRows()); await saved(text); } catch (e) { setMsg({ text: explain(e as Error), bad: true }); } };
  const out = <button type="button" className="textbtn" onClick={() => db.auth.signOut({ scope: "local" })}>Sign out</button>;

  if (!allowed) return <><h1>No admin access</h1><p className="lead">{who} is signed in but is not an admin of this shop.</p>{out}</>;
  if (editing) return <Editor row={editing === "new" ? undefined : editing} first={Math.min(0, ...(rows ?? []).map((r) => r.position)) - 1} close={() => setEditing(undefined)}
    done={async (text) => { setEditing(undefined); window.scrollTo(0, 0); await run(async () => text); }} />;
  return (
    <>
      <div className="adm-head"><h1>Manage products</h1><button type="button" className="btn" onClick={() => { setMsg(undefined); setEditing("new"); }}>Add a product</button></div>
      <p className="muted adm-who">Signed in as {who}. {out}</p>
      <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>
      {!rows ? !msg && <p className="muted">Loading products…</p> : !rows.length ? <p className="lead">No products yet. Add your first one.</p> : (
        <ul className="adm-list">{rows.map((r, i) => (
          <li key={r.slug}>
            <span className="adm-pic"><Image src={r.images[0].src} alt="" fill sizes="5rem" /></span>
            <div className="adm-name"><h2>{r.name}</h2><p className="muted">{categoryName(r.category) ?? r.category}{r.sample && ", sample"}</p></div>
            <Price key={r.price} row={r} save={(price) => run(async () => { await updateRow(r.slug, { price }); return `${r.name} now costs ₹${price.toLocaleString("en-IN")}.`; })} />
            <div className="adm-checks">
              <label><input type="checkbox" checked={!r.hidden} onChange={() => run(async () => { await updateRow(r.slug, { hidden: !r.hidden }); return r.hidden ? `${r.name} is in the shop.` : `${r.name} is hidden from the shop.`; })} />In the shop</label>
              <label><input type="checkbox" checked={r.sold_out} onChange={() => run(async () => { await updateRow(r.slug, { sold_out: !r.sold_out }); return r.sold_out ? `${r.name} can be ordered again.` : `${r.name} is marked sold out.`; })} />Sold out</label>
            </div>
            <div className="adm-tools">
              <button type="button" className="textbtn" aria-label={`Edit ${r.name}`} onClick={() => { setMsg(undefined); setEditing(r); window.scrollTo(0, 0); }}>Edit</button>
              {i > 0 && <button type="button" className="textbtn" aria-label={`Show ${r.name} first`} onClick={() => run(async () => { await updateRow(r.slug, { position: rows[0].position - 1 }); return `${r.name} is now first, and leads the home page.`; })}>Show first</button>}
              {!r.hidden && <Link className="textbtn" href={`/piece/${r.slug}`} aria-label={`View ${r.name}`}>View</Link>}
              <button type="button" className="textbtn" aria-label={`Delete ${r.name}`} onClick={() => { if (confirm(`Delete ${r.name} and its photos? This cannot be undone.`)) void run(async () => { await deleteRow(r); return `${r.name} is deleted.`; }); }}>Delete</button>
            </div>
          </li>
        ))}</ul>
      )}
    </>
  );
}

function Price({ row, save }: { row: Row; save: (n: number) => Promise<void> }) {
  const [v, setV] = useState(String(row.price)), [busy, setBusy] = useState(false), n = Number(v), ok = /^\d+$/.test(v) && n >= 1 && n <= 1000000;
  const submit = async (e: FormEvent) => { e.preventDefault(); if (!ok || n === row.price) return; setBusy(true); await save(n); setBusy(false); };
  return (
    <form className="adm-price" onSubmit={submit}>
      <label htmlFor={`price-${row.slug}`}><span className="sr">Price of {row.name} in rupees</span><span aria-hidden="true">₹</span></label>
      <input id={`price-${row.slug}`} inputMode="numeric" value={v} aria-invalid={!ok} onChange={(e) => setV(e.target.value.replace(/[,\s₹]/g, ""))} />
      {v !== String(row.price) && <button className="btn" disabled={!ok || busy}>{busy ? "Saving…" : "Save"}</button>}
    </form>
  );
}
