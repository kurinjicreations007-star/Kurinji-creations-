"use client";
import { useState, type FormEvent } from "react";
import { db, must, say, type Category } from "./db";
import { Status } from "./status";
import { useWork } from "./use-work";

const load = async () => { const { data, error } = await db.from("product_categories").select("id,name,parent_id,attributes,slug,sort_order").order("sort_order").order("name"); if (error) throw error; return data as (Category & { slug: string; sort_order: number })[]; };
const split = (v: string) => [...new Set(v.split(",").map((x) => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 12);

/** The types customers browse by, and the details that products of each type are asked for. */
export function Types({ back }: { back: () => Promise<void> }) {
  const { data, msg, busy, run } = useWork(load, true), [open, setOpen] = useState("");
  const values = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); return { name: String(f.get("name")).trim(), parent: String(f.get("parent") ?? "") || null, attributes: split(String(f.get("details"))) }; };
  const check = (name: string, id?: string) => { if (name.length < 2) throw say("Enter a name for the type."); if (data!.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) throw say("There is already a type with this name."); };
  const add = (e: FormEvent<HTMLFormElement>) => { const form = e.currentTarget, v = values(e); void run(async () => { check(v.name); const base = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "type", slug = data!.some((c) => c.slug === base) ? `${base}-${data!.length + 1}` : base; await must(db.from("product_categories").insert({ name: v.name, parent_id: v.parent, attributes: v.attributes, slug, sort_order: Math.max(0, ...data!.map((c) => c.sort_order)) + 1 }).select("id")); form.reset(); return `${v.name} is added.`; }); };
  const fields = (c?: Category) => { const id = c?.id ?? "new"; return <><div className="field"><label htmlFor={`n-${id}`}>Name</label><input id={`n-${id}`} name="name" maxLength={60} defaultValue={c?.name} /></div>
    {!c && <div className="field"><label htmlFor="parent">Part of</label><select id="parent" name="parent"><option value="">Nothing, it is a main type</option>{data!.filter((x) => !x.parent_id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
    <div className="field wide"><label htmlFor={`d-${id}`}>Details to fill in for these products (optional)</label><input id={`d-${id}`} name="details" defaultValue={c?.attributes.join(", ")} aria-describedby={`h-${id}`} /><p className="muted" id={`h-${id}`}>Separate with commas, for example Stone, Clasp, Chain length.</p></div></>; };
  const one = (c: Category) => <li key={c.id} aria-label={c.name}><span>{c.name}{c.attributes.length > 0 && <span className="muted"> {c.attributes.join(", ")}</span>}</span><button type="button" className="textbtn" aria-expanded={open === c.id} aria-label={`Change ${c.name}`} onClick={() => setOpen(open === c.id ? "" : c.id)}>Change</button>
    {open === c.id && <form className="fields adm-move" onSubmit={(e) => { const v = values(e); void run(async () => { check(v.name, c.id); await must(db.from("product_categories").update({ name: v.name, attributes: v.attributes }).eq("id", c.id).select("id")); setOpen(""); return `${v.name} is saved.`; }); }} noValidate>{fields(c)}<div><button className="btn" disabled={busy}>Save type</button></div></form>}</li>;
  return (
    <>
      <button type="button" className="textbtn" onClick={() => void back()}>Back to products</button>
      <h1>Types of product</h1>
      <Status msg={msg} />
      {!data ? !msg && <p className="muted">Loading types…</p> : <>
        <form className="fields adm-form" onSubmit={add} noValidate><h2 className="wide">Add a type</h2>{fields()}<div className="wide"><button className="btn" disabled={busy}>Add type</button></div></form>
        {data.filter((g) => !g.parent_id).map((g) => <section key={g.id} className="adm-form" aria-label={g.name}><ul className="adm-rows">{[g, ...data.filter((c) => c.parent_id === g.id)].map(one)}</ul></section>)}
      </>}
    </>
  );
}
