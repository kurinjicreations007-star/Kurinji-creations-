/** Products as a spreadsheet. One line for each choice; the product's own details are on its first line.
 *  Reading is kept apart from saving, so the admin sees every change and mistake before anything is written. */
export type CsvRow = {
  id: string; slug: string; name: string; category_id: string | null; short_description: string | null; description: string | null; price_paise: number; compare_at_price_paise: number | null; stock_quantity: number; low_stock_threshold: number;
  colour: string | null; material: string | null; dimensions: string | null; weight_grams: number | null; care_instructions: string | null; video_url: string | null; audience: string; occasions: string[]; tags: string[]; size_label: string | null;
  gst_bps: number; hsn_code: string | null; return_days: number; seo_title: string | null; seo_description: string | null; is_sample: boolean;
  product_images: { image_url: string; alt_text: string | null }[]; product_variants: { id: string; colour: string | null; size: string | null; price_paise: number | null; stock_quantity: number }[];
};
type Cat = { id: string; name: string };
type Variant = { id?: string; colour: string | null; size: string | null; price_paise: number | null; stock: number; was: number };
/** A photo that is already in the shop, or the name of a file to upload. */
export type Photo = { src: string; alt: string } | { file: string };
export type Change = { line: number; id: string | null; name: string; product: Record<string, unknown> & { variants: Variant[] }; photos: Photo[]; shown?: boolean };

export const heads = ["Link name", "Name", "Type", "Price", "Price before discount", "Stock", "Colour choice", "Size choice", "Choice price", "One-line description", "Details", "Main colour", "Material", "Measurements", "Weight in grams", "Good for", "Made for", "Size name", "Low stock", "Days to return", "GST percent", "HSN code", "Search words", "Care", "Video", "Search title", "Search description", "Photos", "In the shop"] as const;
type Head = (typeof heads)[number];
const occasions = ["Everyday", "Festive", "Wedding", "Gift"], audiences = ["everyone", "women", "men", "kids"];

/** Spreadsheets run a cell that starts like a formula, so those get a quote in front. Reading takes it off again. */
const cell = (v: unknown) => { const s = String(v ?? ""), safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; };
const rs = (p: number | null) => (p == null ? "" : p / 100);
export function toCsv(rows: CsvRow[], cats: Cat[], shown: (r: CsvRow) => boolean) {
  const out = [heads.map(cell).join(",")];
  for (const r of rows) for (const [i, v] of (r.product_variants.length ? r.product_variants : [undefined]).entries()) {
    const first = i === 0, m: Partial<Record<Head, unknown>> = { "Link name": r.slug, Name: r.name, Stock: v ? v.stock_quantity : r.stock_quantity, "Colour choice": v?.colour, "Size choice": v?.size, "Choice price": v && rs(v.price_paise), ...(first && {
      Type: cats.find((c) => c.id === r.category_id)?.name, Price: rs(r.price_paise), "Price before discount": rs(r.compare_at_price_paise), "One-line description": r.short_description, Details: r.description, "Main colour": r.colour, Material: r.material, Measurements: r.dimensions, "Weight in grams": r.weight_grams,
      "Good for": r.occasions.join("; "), "Made for": r.audience, "Size name": r.size_label, "Low stock": r.low_stock_threshold, "Days to return": r.return_days, "GST percent": r.gst_bps / 100, "HSN code": r.hsn_code, "Search words": r.tags.join("; "), Care: r.care_instructions, Video: r.video_url, "Search title": r.seo_title, "Search description": r.seo_description,
      Photos: r.product_images.map((p) => p.image_url).join("; "), "In the shop": shown(r) ? "yes" : "no" }) };
    out.push(heads.map((h) => cell(m[h])).join(","));
  }
  return `\uFEFF${out.join("\r\n")}\r\n`; // the mark at the start makes Excel read ₹ and Tamil letters correctly
}

export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const s = text.replace(/^\uFEFF/, ""), top = s.split("\n", 1)[0], by = ([",", ";", "\t"] as const).reduce((a, b) => (top.split(b).length > top.split(a).length ? b : a));
  const rows: { line: number; cells: string[] }[] = []; let cells: string[] = [], cur = "", quoted = false, line = 1, start = 1;
  const end = () => { cells.push(cur); cur = ""; if (cells.some((c) => c.trim())) rows.push({ line: start, cells }); cells = []; start = line; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]; if (c === "\n") line++;
    if (quoted) { if (c !== '"') cur += c; else if (s[i + 1] === '"') { cur += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cur) quoted = true; else if (c === by) { cells.push(cur); cur = ""; } else if (c === "\n") end(); else if (c !== "\r") cur += c;
  }
  end(); return rows;
}

/** Only the columns in the file change. An empty cell clears that detail, except name, type, price and stock. Choices that are not in the file stay. */
export function readCatalogue(text: string, rows: CsvRow[], cats: Cat[], files: string[]): { changes: Change[]; errors: string[] } {
  const [top, ...body] = parseCsv(text), errors: string[] = [], changes: Change[] = [], plain = (v: string) => v.trim().toLowerCase();
  if (!top) return { changes, errors: ["The file is empty."] };
  if (text.includes("\uFFFD")) return { changes, errors: ["Some letters could not be read. In Excel, save the file as “CSV UTF-8”."] };
  const at = new Map(top.cells.map((h, i) => [plain(h), i])), has = (h: Head) => at.has(plain(h));
  const unknown = top.cells.filter((h) => h.trim() && !heads.some((x) => plain(x) === plain(h)));
  if (unknown.length) errors.push(`These columns are not known: ${unknown.join(", ")}. Use the names from the downloaded file.`);
  if (!has("Name")) return { changes, errors: [...errors, "The file needs a column called Name."] };
  const get = (r: { cells: string[] }, h: Head) => (r.cells[at.get(plain(h)) ?? -1] ?? "").trim().replace(/^'(?=[=+\-@])/, ""), list = (v: string) => [...new Set(v.split(";").map((x) => x.trim()).filter(Boolean))];
  const groups = new Map<string, typeof body>();
  for (const r of body) { const key = get(r, "Link name") || `name:${plain(get(r, "Name"))}`; groups.set(key, [...(groups.get(key) ?? []), r]); }
  const used = new Set<string>();
  for (const [key, group] of groups) {
    const r = group[0], bad = (m: string, line = r.line) => errors.push(`Line ${line}: ${m}`), slug = get(r, "Link name"), name = get(r, "Name"), old = slug ? rows.find((x) => x.slug === slug) : rows.find((x) => plain(x.name) === key.slice(5)), count = errors.length;
    if (slug && !old) { bad(`there is no product with the link name ${slug}. Leave it empty for a new product.`); continue; }
    if (old && used.has(old.id)) { bad(`${old.name} is in the file twice.`); continue; }
    if (old) used.add(old.id);
    if (name.length < 2 || name.length > 80) bad("enter a name of 2 to 80 letters.");
    const num = (h: Head, label: string, min: number, max: number, keep: number | null, src = r) => { if (!has(h)) return keep; const v = get(src, h).replace(/[,₹\s]/g, ""); if (!v) return null; const n = Number(v); if (!/^\d+(\.\d{1,2})?$/.test(v) || n < min || n > max || (h !== "GST percent" && !Number.isInteger(n))) { bad(`${label} “${get(src, h)}” is not a number the shop can use.`, src.line); return keep; } return n; };
    const words = (h: Head, keep: string | null, max: number) => { if (!has(h)) return keep; const v = get(r, h); if (v.length > max) bad(`${h} is longer than ${max} letters.`); return v || null; };
    const price = num("Price", "the price", 1, 1000000, old ? old.price_paise / 100 : null) ?? (old ? old.price_paise / 100 : null), mrp = num("Price before discount", "the price before discount", 1, 1000000, old?.compare_at_price_paise ? old.compare_at_price_paise / 100 : null);
    if (price === null) bad("enter the price in rupees."); else if (mrp !== null && mrp < price) bad("the price before discount must be higher than the price.");
    const type = get(r, "Type"), cat = type ? cats.find((c) => plain(c.name) === plain(type))?.id : old?.category_id;
    if (type && !cat) bad(`there is no type called ${type}.`); else if (!cat && !old) bad("enter a type.");
    const suits = has("Good for") ? list(get(r, "Good for")).map((o) => occasions.find((x) => plain(x) === plain(o)) ?? (bad(`“${o}” is not one of ${occasions.join(", ")}.`), o)) : old?.occasions ?? [];
    const who = has("Made for") ? plain(get(r, "Made for")) || "everyone" : old?.audience ?? "everyone"; if (!audiences.includes(who)) bad(`Made for must be one of ${audiences.join(", ")}.`);
    const video = words("Video", old?.video_url ?? null, 300); if (video && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(video)) bad("the video must be a YouTube link.");
    const hsn = words("HSN code", old?.hsn_code ?? null, 20); if (hsn && !/^\d{4,8}$/.test(hsn)) bad("an HSN code has 4 to 8 digits.");
    const show = plain(get(r, "In the shop")); if (show && !["yes", "no"].includes(show)) bad("In the shop must be yes or no.");

    const variants: Variant[] = (old?.product_variants ?? []).map((v) => ({ id: v.id, colour: v.colour, size: v.size, price_paise: v.price_paise, stock: v.stock_quantity, was: v.stock_quantity })), same = (v: Variant, c: string, s: string) => plain(v.colour ?? "") === plain(c) && plain(v.size ?? "") === plain(s), seen = new Set<string>();
    const withChoice = group.filter((x) => get(x, "Colour choice") || get(x, "Size choice"));
    if (group.length > 1 && withChoice.length < group.length) bad(`${name || slug} has ${group.length} lines. Each one needs a colour choice or a size choice.`);
    for (const x of withChoice) {
      const c = get(x, "Colour choice").slice(0, 40), s = get(x, "Size choice").slice(0, 40), k = `${plain(c)}|${plain(s)}`; let v = variants.find((y) => same(y, c, s));
      if (seen.has(k)) { bad("this choice is in the file twice.", x.line); continue; } seen.add(k);
      if (!v) { v = { colour: c || null, size: s || null, price_paise: null, stock: 0, was: 0 }; variants.push(v); }
      const own = num("Choice price", "the choice price", 1, 1000000, v.price_paise === null ? null : v.price_paise / 100, x); v.price_paise = own === null ? null : own * 100;
      v.stock = num("Stock", "the stock", 0, 100000, v.stock, x) ?? v.stock;
    }
    const was = old?.stock_quantity ?? 0, stock = variants.length ? was : num("Stock", "the stock", 0, 100000, was) ?? was;
    if (variants.length && !withChoice.length && has("Stock") && get(r, "Stock") && Number(get(r, "Stock")) !== was) bad(`${name} comes in choices. Give the stock on a line for each choice.`);

    const before = old?.product_images ?? [], photos: Photo[] = !has("Photos") || (!get(r, "Photos") && before.length) ? before.map((p) => ({ src: p.image_url, alt: p.alt_text ?? "" }))
      : list(get(r, "Photos")).map((p) => { const kept = before.find((b) => b.image_url === p); if (kept) return { src: kept.image_url, alt: kept.alt_text ?? "" }; if (!files.some((f) => plain(f) === plain(p))) bad(`choose the photo ${p} together with the file, or take it out.`); return { file: p }; });
    if (photos.length > 10) bad("a product can have up to 10 photos.");
    if (errors.length > count) continue;
    const gst = num("GST percent", "the GST rate", 0, 40, (old?.gst_bps ?? 0) / 100) ?? 0;
    const change: Change = { line: r.line, id: old?.id ?? null, name, photos, ...(show && { shown: show === "yes" }), product: {
      name, category_id: cat ?? null, price_paise: price! * 100, compare_at_price_paise: mrp === null || mrp === price ? null : mrp * 100, short_description: words("One-line description", old?.short_description ?? null, 300), description: words("Details", old?.description ?? null, 3000), colour: words("Main colour", old?.colour ?? null, 40), material: words("Material", old?.material ?? null, 60), dimensions: words("Measurements", old?.dimensions ?? null, 80),
      weight_grams: num("Weight in grams", "the weight", 1, 100000, old?.weight_grams ?? null), care_instructions: words("Care", old?.care_instructions ?? null, 300), video_url: video, audience: who, occasions: suits, tags: has("Search words") ? list(get(r, "Search words")).slice(0, 20) : old?.tags ?? [], size_label: words("Size name", old?.size_label ?? null, 40) ?? (variants.some((v) => v.size) ? "Size" : null),
      low_stock_threshold: num("Low stock", "low stock", 0, 100000, old?.low_stock_threshold ?? 3) ?? 3, gst_bps: Math.round(gst * 100), hsn_code: hsn, return_days: num("Days to return", "the days to return", 0, 60, old?.return_days ?? 7) ?? 7, seo_title: words("Search title", old?.seo_title ?? null, 70), seo_description: words("Search description", old?.seo_description ?? null, 200),
      is_sample: old?.is_sample ?? false, stock, was, variants } };
    if (errors.length === count) changes.push(change);
  }
  if (!body.length) errors.push("The file has no products in it.");
  return { changes, errors };
}
