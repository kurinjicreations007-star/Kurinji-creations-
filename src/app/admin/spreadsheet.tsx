"use client";
import { useState } from "react";
import { readCatalogue, toCsv, type Change, type Photo } from "@/lib/catalogue-csv";
import { db, explain, isShown, removePhotos, saveProduct, showing, updateRow, uploadPhoto, type Category, type Row, type Said } from "./db";
import { Status } from "./status";

const plain = (v: string) => v.trim().toLowerCase();
/** Products out to a spreadsheet and back in. Nothing is saved until the whole file is free of mistakes. */
export function Spreadsheet({ rows, categories, back }: { rows: Row[]; categories: Category[]; back: (text?: string) => Promise<void> }) {
  const [text, setText] = useState<string>(), [photos, setPhotos] = useState<File[]>([]), [msg, setMsg] = useState<Said>(), [busy, setBusy] = useState(""), [done, setDone] = useState<string[]>([]);
  const read = text === undefined ? undefined : readCatalogue(text, rows, categories, photos.map((f) => f.name)), fresh = read?.changes.filter((c) => !c.id).length ?? 0, old = (read?.changes.length ?? 0) - fresh;
  const download = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([toCsv(rows, categories, (r) => isShown(r as Row))], { type: "text/csv" })); a.download = `kurinji-products-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const open = async (f?: File) => { setDone([]); setMsg(undefined); if (!f) return setText(undefined); if (/\.(xlsx?|ods|numbers)$/i.test(f.name)) { setText(undefined); return setMsg({ text: "Save the spreadsheet as “CSV UTF-8” first, then choose that file.", bad: true }); } setText(await f.text()); };
  const save = async (changes: Change[]) => {
    const uploaded = new Map<string, string>(), ok: string[] = [];
    for (const [i, c] of changes.entries()) {
      setBusy(`Saving ${i + 1} of ${changes.length}…`); const mine: string[] = [];
      try {
        const images: { src: string; alt: string }[] = [];
        for (const [n, p] of c.photos.entries()) {
          if (!("file" in p)) { images.push(p); continue; }
          // The same photo on two products is sent twice, so that deleting one product leaves the other whole.
          const src = await uploadPhoto(photos.find((f) => plain(f.name) === plain((p as { file: string }).file))!); mine.push(src); uploaded.set(src, c.name); images.push({ src, alt: n ? `${c.name}, photo ${n + 1}` : c.name });
        }
        const slug = await saveProduct(c.id, { ...c.product, images, draft: true }), was = rows.find((r) => r.id === c.id);
        if (was) await removePhotos(was.product_images.map((x) => x.image_url).filter((s) => !images.some((x) => x.src === s)));
        if (c.shown !== undefined && images.length) {
          const { data, error } = await db.from("products").select("id,is_sample").eq("slug", slug).limit(1); if (error) throw error;
          if (data[0]) await updateRow(data[0].id, showing(data[0] as Row, c.shown));
        }
        ok.push(c.name); setDone([...ok]);
      } catch (e) { await removePhotos(mine); setBusy(""); setMsg({ text: `${c.name} did not save: ${explain(e as Error)} ${ok.length ? `The ${ok.length} before it are saved.` : "Nothing was changed."}`, bad: true }); return; }
    }
    setBusy(""); await back(`${changes.length} ${changes.length === 1 ? "product is" : "products are"} saved.`);
  };
  const what = (p: Photo[]) => (p.length ? `${p.length} ${p.length === 1 ? "photo" : "photos"}` : "no photo yet, so it stays hidden");
  return (
    <>
      <button type="button" className="textbtn" disabled={!!busy} onClick={() => void back()}>Back to products</button>
      <h1>Products by spreadsheet</h1>
      <Status msg={msg} />
      <ol className="steps">
        <li><h2 className="step">Download your products</h2><p>Open the file in Excel or Google Sheets. Change what you like, and add new products on new lines with the link name left empty.</p><button type="button" className="btn btn-line" onClick={download}>Download products</button></li>
        <li><h2 className="step">Choose the changed file</h2><p>Save it as “CSV UTF-8”. Products that are not in the file stay as they are.</p><div className="field"><label htmlFor="sheet">Spreadsheet</label><input id="sheet" type="file" accept=".csv,text/csv" disabled={!!busy} onChange={(e) => void open(e.target.files?.[0])} /></div>
          <div className="field"><label htmlFor="pics">Photos for new products (optional)</label><input id="pics" type="file" accept="image/*" multiple disabled={!!busy} aria-describedby="pics-n" onChange={(e) => setPhotos([...(e.target.files ?? [])])} /><p className="muted" id="pics-n">In the Photos column write the file names, for example ring1.jpg; ring2.jpg, and choose the same files here.</p></div></li>
        {read && !done.length && <li><h2 className="step">Check and save</h2>
          {read.errors.length > 0 ? <div role="alert"><p className="error">{read.errors.length === 1 ? "One thing needs" : `${read.errors.length} things need`} correcting in the file. Nothing is saved yet.</p><ul className="details">{read.errors.slice(0, 30).map((e) => <li key={e}>{e}</li>)}</ul>{read.errors.length > 30 && <p className="muted">and {read.errors.length - 30} more.</p>}</div>
            : <><p>{[fresh && `${fresh} new`, old && `${old} already in the shop`].filter(Boolean).join(" and ")}.</p><ul className="adm-rows">{read.changes.slice(0, 50).map((c) => <li key={c.line}><span>{c.name}</span><span className="muted">{c.id ? "updated" : "new"}, {what(c.photos)}</span></li>)}</ul>{read.changes.length > 50 && <p className="muted">and {read.changes.length - 50} more.</p>}
              <button type="button" className="btn" disabled={!!busy || !read.changes.length} onClick={() => void save(read.changes)}>Save {read.changes.length} {read.changes.length === 1 ? "product" : "products"}</button></>}</li>}
      </ol>
      {busy && <p role="status">{busy}</p>}
    </>
  );
}
