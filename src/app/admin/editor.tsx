"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { categories } from "@/data/shop";
import type { Row } from "@/lib/rows";
import { explain, insertRow, removePhotos, updateRow, uploadPhoto } from "./db";

const presets = {
  none: { label: "", values: "" },
  ring: { label: "Ring size (Indian)", values: "8, 10, 12, 14, 16, 18, 20" },
  bangle: { label: "Bangle size", values: "2.2, 2.4, 2.6, 2.8" },
  other: { label: "", values: "" },
};
type Photo = { src: string; alt: string; file?: File };
const slugOf = (name: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "") || "piece";
const split = (s: string, by: RegExp) => [...new Set(s.split(by).map((x) => x.trim()).filter(Boolean))];

export function Editor({ row, first, close, done }: { row?: Row; first: number; close: () => void; done: (text: string) => Promise<void> }) {
  const [f, setF] = useState({
    name: row?.name ?? "", category: row?.category ?? categories[0].slug as string, price: row ? String(row.price) : "", summary: row?.summary ?? "", details: row?.details.join("\n") ?? "",
    kind: (!row?.option_label ? "none" : row.option_label === presets.ring.label ? "ring" : row.option_label === presets.bangle.label ? "bangle" : "other") as keyof typeof presets,
    label: row?.option_label ?? "", values: row?.option_values.join(", ") ?? "", sample: row?.sample ?? false,
  });
  const [photos, setPhotos] = useState<Photo[]>(row?.images ?? []), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const pick = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (photos.length + files.length > 6) { setError("A product can have up to 6 photos."); return; }
    setError(""); setPhotos([...photos, ...files.map((file) => ({ file, src: URL.createObjectURL(file), alt: "" }))]);
  };
  const fail = (text: string, id: string) => { setError(text); document.getElementById(id)?.focus(); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = f.name.trim(), price = Number(f.price.replace(/[,\s₹]/g, "")), details = split(f.details, /\n/), values = f.kind === "none" ? [] : split(f.values, /,/), label = f.label.trim();
    if (name.length < 2) return fail("Enter the product name.", "name");
    if (!Number.isInteger(price) || price < 1 || price > 1000000) return fail("Enter the price in whole rupees, for example 1490.", "price");
    if (!photos.length) return fail("Add at least one photo.", "photos");
    if (details.length > 12) return fail("Use up to 12 detail lines.", "details");
    if (f.kind !== "none" && (!label || !values.length)) return fail("Enter what the customer chooses and the choices, or pick “No choice”.", label ? "values" : "label");
    if (values.length > 30) return fail("Use up to 30 choices.", "values");
    setBusy(true); setError("");
    const uploaded: string[] = [];
    try {
      const images: Row["images"] = [];
      for (const [i, p] of photos.entries()) {
        const src = p.file ? await uploadPhoto(p.file) : p.src;
        if (p.file) uploaded.push(src);
        images.push({ src, alt: p.alt.trim() || (i ? `${name}, photo ${i + 1}` : name) });
      }
      const next = { name, category: f.category, price, summary: f.summary.trim(), details, images, option_label: values.length ? label : null, option_values: values, sample: f.sample };
      if (row) { await updateRow(row.slug, next); await removePhotos(row.images.map((i) => i.src).filter((s) => !images.some((i) => i.src === s))); }
      else await insertRow({ ...next, slug: slugOf(name), sold_out: false, hidden: false, position: first });
      await done(row ? `${name} is saved.` : `${name} is in the shop.`);
    } catch (err) { await removePhotos(uploaded); setBusy(false); setError(explain(err as Error)); }
  };

  return (
    <>
      <h1 ref={heading} tabIndex={-1}>{row ? `Edit ${row.name}` : "Add a product"}</h1>
      <form className="fields adm-form" onSubmit={submit} noValidate>
        <div className="field wide"><label htmlFor="name">Name</label><input id="name" maxLength={80} value={f.name} onChange={set("name")} /></div>
        <div className="field"><label htmlFor="price">Price in rupees</label><input id="price" inputMode="numeric" value={f.price} onChange={set("price")} /></div>
        <div className="field"><label htmlFor="category">Type</label><select id="category" value={f.category} onChange={set("category")}>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>

        <div className="field wide">
          <label htmlFor="photos">Photos</label>
          <p className="muted" id="photos-help">Up to 6. Upright photos on a dark cloth look best. The first one is shown in the shop.</p>
          <input id="photos" type="file" accept="image/*" multiple aria-describedby="photos-help" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
          {photos.length > 0 && <ul className="adm-photos">{photos.map((p, i) => (
            <li key={p.src}>
              {/* A plain img, because a photo that is not uploaded yet exists only in this browser. */}
              <img src={p.src} alt={`Photo ${i + 1}`} />
              {i > 0 && <button type="button" className="textbtn" onClick={() => setPhotos([p, ...photos.filter((x) => x !== p)])}>Make first</button>}
              <button type="button" className="textbtn" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((x) => x !== p))}>Remove</button>
            </li>
          ))}</ul>}
        </div>

        <div className="field wide"><label htmlFor="summary">One-line description</label><input id="summary" maxLength={300} value={f.summary} onChange={set("summary")} /></div>
        <div className="field wide"><label htmlFor="details">Details, one on each line</label><textarea id="details" rows={4} value={f.details} onChange={set("details")} /></div>
        <div className="field wide"><label htmlFor="kind">Does the customer choose a size?</label>
          <select id="kind" value={f.kind} onChange={(e) => { const kind = e.target.value as keyof typeof presets; setF({ ...f, kind, ...presets[kind] }); }}><option value="none">No choice</option><option value="ring">Ring sizes</option><option value="bangle">Bangle sizes</option><option value="other">Something else, such as colour</option></select></div>
        {f.kind !== "none" && <>
          <div className="field"><label htmlFor="label">What they choose</label><input id="label" maxLength={40} readOnly={f.kind !== "other"} value={f.label} onChange={set("label")} /></div>
          <div className="field"><label htmlFor="values">Choices, separated by commas</label><input id="values" value={f.values} onChange={set("values")} /></div>
        </>}
        {row?.sample && <label className="adm-check wide"><input type="checkbox" checked={f.sample} onChange={(e) => setF({ ...f, sample: e.target.checked })} />This is only a sample. Untick it once the photos and price are your own.</label>}
        {error && <p className="error wide" role="alert">{error}</p>}
        <div className="wide adm-save"><button className="btn" disabled={busy}>{busy ? "Saving…" : row ? "Save product" : "Add to the shop"}</button><button type="button" className="textbtn" disabled={busy} onClick={close}>Cancel</button></div>
      </form>
    </>
  );
}
