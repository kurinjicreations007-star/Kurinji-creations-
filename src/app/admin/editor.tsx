"use client";
import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { audiences, occasions } from "@/data/shop";
import { explain, removePhotos, saveProduct, uploadPhoto, type Category, type Row } from "./db";

const presets = { ring: { label: "Ring size (Indian)", sizes: ["8", "10", "12", "14", "16", "18", "20"] }, bangle: { label: "Bangle size", sizes: ["2.2", "2.4", "2.6", "2.8"] } };
type Photo = { src: string; alt: string; file?: File };
type Choice = { key: string; id?: string; colour: string; size: string; price: string; stock: string; was: number };
const split = (s: string, by: RegExp) => [...new Set(s.split(by).map((x) => x.trim()).filter(Boolean))];
const number = (s: string) => { const v = s.replace(/[,\s₹]/g, ""); return /^\d{1,7}$/.test(v) ? Number(v) : NaN; };
const paise = (n?: number | null) => (n ? String(n / 100) : "");

export function Editor({ row, categories, close, done }: { row?: Row; categories: Category[]; close: () => void; done: (text: string) => Promise<void> }) {
  const [f, setF] = useState({
    name: row?.name ?? "", category: row?.category_id ?? "", price: paise(row?.price_paise), mrp: paise(row?.compare_at_price_paise), stock: String(row?.stock_quantity ?? 1), low: String(row?.low_stock_threshold ?? 3),
    summary: row?.short_description ?? "", details: row?.description ?? "", colour: row?.colour ?? "", material: row?.material ?? "", dimensions: row?.dimensions ?? "", weight: String(row?.weight_grams ?? ""), care: row?.care_instructions ?? "", video: row?.video_url ?? "",
    audience: row?.audience ?? "everyone", tags: row?.tags.join(", ") ?? "", sizeLabel: row?.size_label ?? "Size", gst: String((row?.gst_bps ?? 0) / 100), hsn: row?.hsn_code ?? "", returns: String(row?.return_days ?? 7), seoTitle: row?.seo_title ?? "", seoText: row?.seo_description ?? "",
  });
  const [suits, setSuits] = useState<string[]>(row?.occasions ?? []), [sample, setSample] = useState(row?.is_sample ?? false);
  const [specs, setSpecs] = useState<Record<string, string>>(row?.specs ?? {}), cat = categories.find((c) => c.id === f.category);
  // The law asks for the country of origin, so every product has a place for it.
  const asked = [...new Set(["Country of origin", ...(categories.find((c) => c.id === cat?.parent_id)?.attributes ?? []), ...(cat?.attributes ?? []), ...Object.keys(row?.specs ?? {})])];
  const [photos, setPhotos] = useState<Photo[]>(row?.product_images.map((i) => ({ src: i.image_url, alt: i.alt_text ?? "" })) ?? []);
  const [choices, setChoices] = useState<Choice[]>(row?.product_variants.map((v) => ({ key: v.id, id: v.id, colour: v.colour ?? "", size: v.size ?? "", price: paise(v.price_paise), stock: String(v.stock_quantity), was: v.stock_quantity })) ?? []);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const pickPhotos = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (photos.length + files.length > 10) { setError("A product can have up to 10 photos."); return; }
    setError(""); setPhotos([...photos, ...files.map((file) => ({ file, src: URL.createObjectURL(file), alt: "" }))]);
  };
  const add = (sizes: string[]) => setChoices([...choices, ...sizes.filter((s) => !s || !choices.some((c) => c.size === s)).map((size) => ({ key: crypto.randomUUID(), colour: "", size, price: "", stock: "1", was: 0 }))]);
  const preset = (p: (typeof presets)[keyof typeof presets]) => { setF({ ...f, sizeLabel: p.label }); add(p.sizes); };
  const change = (key: string, k: "colour" | "size" | "price" | "stock", v: string) => setChoices(choices.map((c) => (c.key === key ? { ...c, [k]: v } : c)));
  const fail = (text: string, id: string) => { setError(text); document.getElementById(id)?.focus(); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = f.name.trim(), price = number(f.price), mrp = f.mrp.trim() ? number(f.mrp) : null, stock = number(f.stock), low = number(f.low), weight = f.weight.trim() ? number(f.weight) : null;
    if (name.length < 2) return fail("Enter the product name.", "name");
    if (!(price >= 1 && price <= 1000000)) return fail("Enter the price in whole rupees, for example 1490.", "price");
    if (mrp !== null && !(mrp >= price && mrp <= 1000000)) return fail("The price before discount must be higher than the price. Leave it empty if there is no discount.", "mrp");
    if (!f.category) return fail("Choose a type.", "category");
    if (!choices.length && Number.isNaN(stock)) return fail("Enter how many you have, for example 5.", "stock");
    if (Number.isNaN(low)) return fail("Enter a number, for example 3.", "low");
    if (!photos.length) return fail("Add at least one photo.", "photos");
    const seen = new Set<string>();
    for (const c of choices) {
      const key = `${c.colour.trim().toLowerCase()}|${c.size.trim().toLowerCase()}`;
      if (key === "|") return fail("Give every choice a colour or a size.", `size-${c.key}`);
      if (seen.has(key)) return fail("Two choices are the same. Give each one a different colour or size.", `size-${c.key}`);
      if (Number.isNaN(number(c.stock))) return fail("Enter the stock of every choice.", `stock-${c.key}`);
      if (c.price.trim() && !(number(c.price) >= 1 && number(c.price) <= 1000000)) return fail("Enter the price in whole rupees, or leave it empty to use the main price.", `price-${c.key}`);
      seen.add(key);
    }
    if (weight !== null && !(weight >= 1)) return fail("Enter the weight in grams, or leave it empty.", "weight");
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(f.gst.trim()) || Number(f.gst) > 40) return fail("Enter the GST rate as a number, for example 3. Enter 0 for none.", "gst");
    if (f.hsn.trim() && !/^\d{4,8}$/.test(f.hsn.trim())) return fail("An HSN code has 4 to 8 digits. Leave it empty if you do not know it.", "hsn");
    if (!(number(f.returns) <= 60)) return fail("Enter the days from 0 to 60. 0 means it cannot be returned.", "returns");
    if (f.video.trim() && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(f.video.trim())) return fail("Paste a YouTube link, or leave it empty.", "video");
    setBusy(true); setError("");
    const uploaded: string[] = [];
    try {
      const images: { src: string; alt: string }[] = [];
      for (const [i, p] of photos.entries()) {
        const src = p.file ? await uploadPhoto(p.file) : p.src;
        if (p.file) uploaded.push(src);
        images.push({ src, alt: p.alt.trim() || (i ? `${name}, photo ${i + 1}` : name) });
      }
      const text = (v: string) => v.trim() || null;
      await saveProduct(row?.id ?? null, {
        name, category_id: f.category, price_paise: price * 100, compare_at_price_paise: mrp === null || mrp === price ? null : mrp * 100, short_description: text(f.summary), description: text(split(f.details, /\n/).join("\n")),
        colour: text(f.colour), material: text(f.material), dimensions: text(f.dimensions), weight_grams: weight, care_instructions: text(f.care), video_url: text(f.video), audience: f.audience, occasions: suits, tags: split(f.tags, /,/).slice(0, 20),
        size_label: choices.some((c) => c.size.trim()) ? text(f.sizeLabel) : null, low_stock_threshold: low, is_sample: sample, gst_bps: Math.round(Number(f.gst) * 100), hsn_code: text(f.hsn), return_days: number(f.returns), seo_title: text(f.seoTitle), seo_description: text(f.seoText), specs: Object.fromEntries(asked.flatMap((k) => (specs[k]?.trim() ? [[k, specs[k].trim()]] : []))), stock: choices.length ? row?.stock_quantity ?? 0 : stock, was: row?.stock_quantity ?? 0, images,
        variants: choices.map((c) => ({ id: c.id, colour: text(c.colour), size: text(c.size), price_paise: c.price.trim() ? number(c.price) * 100 : null, stock: number(c.stock), was: c.was })),
      });
      await removePhotos((row?.product_images ?? []).map((i) => i.image_url).filter((s) => !images.some((i) => i.src === s)));
      await done(row ? `${name} is saved.` : `${name} is in the shop.`);
    } catch (err) { await removePhotos(uploaded); setBusy(false); setError(explain(err as Error)); }
  };
  const field = (k: keyof typeof f, label: string, p: InputHTMLAttributes<HTMLInputElement> & { wide?: boolean; help?: string } = {}) => { const { wide, help, ...rest } = p; return <div className={wide ? "field wide" : "field"}><label htmlFor={k}>{label}</label>{help && <p className="muted" id={`${k}-help`}>{help}</p>}<input id={k} aria-describedby={help ? `${k}-help` : undefined} value={f[k]} onChange={set(k)} {...rest} /></div>; };

  return (
    <>
      <h1 ref={heading} tabIndex={-1}>{row ? `Edit ${row.name}` : "Add a product"}</h1>
      <form className="fields adm-form" onSubmit={submit} noValidate>
        {field("name", "Name", { maxLength: 80, wide: true })}
        {field("price", "Price in rupees", { inputMode: "numeric" })}
        {field("mrp", "Price before discount (optional)", { inputMode: "numeric" })}
        <div className="field"><label htmlFor="category">Type</label><select id="category" value={f.category} onChange={set("category")}><option value="">Choose</option>{categories.filter((c) => !c.parent_id).map((g) => <optgroup key={g.id} label={g.name}><option value={g.id}>{g.name}, general</option>{categories.filter((c) => c.parent_id === g.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></div>
        {!choices.length && field("stock", "How many you have", { inputMode: "numeric" })}

        <div className="field wide">
          <label htmlFor="photos">Photos</label>
          <p className="muted" id="photos-help">Up to 10. Upright photos on a dark cloth look best. The first one is shown in the shop.</p>
          <input id="photos" type="file" accept="image/*" multiple aria-describedby="photos-help" onChange={(e) => { pickPhotos(e.target.files); e.target.value = ""; }} />
          {photos.length > 0 && <ul className="adm-photos">{photos.map((p, i) => (
            <li key={p.src}>
              {/* A plain img, because a photo that is not uploaded yet exists only in this browser. */}
              <img src={p.src} alt={`Photo ${i + 1}`} />
              {i > 0 && <button type="button" className="textbtn" onClick={() => setPhotos([p, ...photos.filter((x) => x !== p)])}>Make first</button>}
              <button type="button" className="textbtn" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((x) => x !== p))}>Remove</button>
            </li>
          ))}</ul>}
        </div>

        <fieldset className="wide adm-group">
          <legend>Sizes and colours</legend>
          <p className="muted">Add these only if the customer must choose. Each one has its own stock.</p>
          {choices.some((c) => c.size.trim()) && field("sizeLabel", "What the size is called", { maxLength: 40 })}
          {choices.length > 0 && <ul className="adm-choices">{choices.map((c, i) => <li key={c.key}>
            {([["colour", "Colour"], ["size", "Size"], ["price", "Own price"], ["stock", "Stock"]] as const).map(([k, label]) => <div className="field" key={k}><label htmlFor={`${k}-${c.key}`}>{label}<span className="sr"> of choice {i + 1}</span></label><input id={`${k}-${c.key}`} maxLength={40} inputMode={k === "price" || k === "stock" ? "numeric" : undefined} placeholder={k === "price" ? f.price : undefined} value={c[k]} onChange={(e) => change(c.key, k, e.target.value)} /></div>)}
            <button type="button" className="textbtn" aria-label={`Remove choice ${i + 1}`} onClick={() => setChoices(choices.filter((x) => x.key !== c.key))}>Remove</button>
          </li>)}</ul>}
          <p className="adm-adds"><button type="button" className="textbtn" onClick={() => add([""])}>Add a choice</button><button type="button" className="textbtn" onClick={() => preset(presets.ring)}>Add ring sizes</button><button type="button" className="textbtn" onClick={() => preset(presets.bangle)}>Add bangle sizes</button></p>
        </fieldset>

        {field("summary", "One-line description", { maxLength: 300, wide: true })}
        <div className="field wide"><label htmlFor="details">Details, one on each line</label><textarea id="details" rows={4} maxLength={3000} value={f.details} onChange={set("details")} /></div>
        {field("colour", "Main colour", { maxLength: 40, list: "colours" })}
        {field("material", "Material", { maxLength: 60 })}
        <datalist id="colours">{["Blue", "Silver", "Blue and silver", "Gold", "Rose gold", "Red", "Green", "Pink", "White", "Black"].map((c) => <option key={c} value={c} />)}</datalist>
        {field("dimensions", "Measurements", { maxLength: 80, placeholder: "4 × 2 cm" })}
        {field("weight", "Weight in grams", { inputMode: "numeric" })}
        {asked.map((k, i) => <div className="field" key={k}><label htmlFor={`spec-${i}`}>{k}</label><input id={`spec-${i}`} maxLength={120} value={specs[k] ?? ""} onChange={(e) => setSpecs({ ...specs, [k]: e.target.value })} /></div>)}
        <fieldset className="wide adm-group"><legend>Good for</legend><div className="adm-ticks">{occasions.map((o) => <label className="adm-check" key={o}><input type="checkbox" checked={suits.includes(o)} onChange={() => setSuits(suits.includes(o) ? suits.filter((x) => x !== o) : [...suits, o])} />{o}</label>)}</div></fieldset>
        <div className="field"><label htmlFor="audience">Made for</label><select id="audience" value={f.audience} onChange={set("audience")}><option value="everyone">Everyone</option>{Object.entries(audiences).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {field("low", "Warn when stock falls to", { inputMode: "numeric" })}
        {field("returns", "Days to return it", { inputMode: "numeric", help: "0 means it cannot be returned, for example earrings or made to order." })}
        {field("gst", "GST rate in percent", { inputMode: "decimal", help: "Already part of the price. Shown on invoices only if you have a GSTIN." })}
        {field("hsn", "HSN code (optional)", { inputMode: "numeric" })}
        {field("tags", "Other words people search for", { wide: true, help: "Separate with commas, for example kammal, jimikki." })}
        {field("care", "Care", { maxLength: 300, wide: true })}
        {field("video", "YouTube video link", { type: "url", wide: true })}
        {field("seoTitle", "Title in Google (optional)", { maxLength: 70, wide: true, help: "Leave empty to use the name." })}
        {field("seoText", "Text in Google (optional)", { maxLength: 200, wide: true, help: "Leave empty to use the one-line description." })}
        {row?.is_sample && <label className="adm-check wide"><input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} />This is only a sample. Untick it once the photos, price and stock are your own.</label>}
        {error && <p className="error wide" role="alert">{error}</p>}
        <div className="wide adm-save"><button className="btn" disabled={busy}>{busy ? "Saving…" : row ? "Save product" : "Add to the shop"}</button><button type="button" className="textbtn" disabled={busy} onClick={close}>Cancel</button></div>
      </form>
    </>
  );
}
