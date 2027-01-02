"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { cleared, countOn, listKeys, sorts, toAddress, valueName, type Facets, type Filters, type ListKey, type SortKey } from "@/lib/filter";
import { rupees } from "@/data/shop";
import { Close } from "@/components/icons";

/** Filters and sorting. Every choice is in the address, so a filtered list can be shared or gone back to. */
export function Controls({ filters: f, facets, total, children }: { filters: Filters; facets: Facets; total: number; children: ReactNode }) {
  const router = useRouter(), [busy, start] = useTransition(), [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDivElement>(null), opener = useRef<HTMLButtonElement>(null);
  // On a phone the filters are a sheet over the list. The keyboard stays inside it until it is closed.
  useEffect(() => {
    if (!open) return;
    const back = opener.current; sheet.current?.querySelector("button")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key !== "Tab" || !sheet.current) return;
      const all = [...sheet.current.querySelectorAll<HTMLElement>("button, input")], end = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
    };
    addEventListener("keydown", key); return () => { removeEventListener("keydown", key); back?.focus(); };
  }, [open]);
  const go = (next: Filters) => start(() => router.replace(toAddress({ ...next, page: 1 }), { scroll: false }));
  const flip = (key: ListKey, value: string) => { const now = f[key] ?? [], next = now.includes(value) ? now.filter((v) => v !== value) : [...now, value]; go({ ...f, [key]: next.length ? next : undefined }); };
  const price = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget), n = (k: string) => { const v = String(d.get(k)).replace(/[,\s₹]/g, ""); return /^\d{1,7}$/.test(v) ? Number(v) : undefined; };
    let min = n("min"), max = n("max"); if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];
    go({ ...f, min, max });
  };
  const on: [string, Filters][] = [
    ...listKeys.flatMap((k) => (f[k] ?? []).map((v): [string, Filters] => [valueName(k, v), { ...f, [k]: f[k]!.length > 1 ? f[k]!.filter((x) => x !== v) : undefined }])),
    ...(f.min !== undefined ? [[`From ${rupees(f.min)}`, { ...f, min: undefined }] as [string, Filters]] : []), ...(f.max !== undefined ? [[`Up to ${rupees(f.max)}`, { ...f, max: undefined }] as [string, Filters]] : []),
    ...(f.rating ? [[`${f.rating} stars and up`, { ...f, rating: undefined }] as [string, Filters]] : []), ...(f.stock ? [["In stock", { ...f, stock: false }] as [string, Filters]] : []), ...(f.offer ? [["On offer", { ...f, offer: false }] as [string, Filters]] : []),
  ];
  const n = countOn(f), tick = (label: string, checked: boolean, change: () => void, count?: number) => <label key={label}><input type="checkbox" checked={checked} onChange={change} /><span>{label}</span>{count !== undefined && <span className="muted">{count}</span>}</label>;
  return (
    <div className="shop">
      <div className="shop-bar">
        <button ref={opener} type="button" className="btn btn-line filter-btn" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(true)}>Filter{n > 0 && ` (${n})`}</button>
        <p role="status" className="muted shop-count">{total} {total === 1 ? "piece" : "pieces"}</p>
        <label className="sort"><span className="sort-word">Sort by</span>
          <select value={f.sort} onChange={(e) => go({ ...f, sort: e.target.value as SortKey })}>{(Object.keys(sorts) as SortKey[]).filter((k) => k === f.sort || ((k !== "match" || f.q) && (k !== "featured" || !f.q) && (k !== "rating" || facets.rated) && (k !== "offer" || facets.offers))).map((k) => <option key={k} value={k}>{sorts[k]}</option>)}</select>
        </label>
      </div>
      {open && <div className="filter-shade" onClick={() => setOpen(false)} />}
      <div id="filters" ref={sheet} className={open ? "filters open" : "filters"} role={open ? "dialog" : "group"} aria-modal={open || undefined} aria-label="Filters">
        {open && <div className="filter-head"><h2>Filters</h2><button type="button" className="tool" aria-label="Close filters" onClick={() => setOpen(false)}><Close /></button></div>}
        {facets.lists.map((l) => <fieldset key={l.key} className={l.key === "size" ? "sizes" : undefined}><legend>{l.label}</legend>{l.choices.map((c) => tick(c.name, !!f[l.key]?.includes(c.value), () => flip(l.key, c.value), c.count))}</fieldset>)}
        {(facets.high > facets.low || f.min !== undefined || f.max !== undefined) && <form key={`${f.min}-${f.max}`} onSubmit={price}><fieldset><legend>Price in rupees</legend><div className="price-row"><input name="min" inputMode="numeric" aria-label="Lowest price" placeholder={String(facets.low)} defaultValue={f.min} /><span aria-hidden="true">to</span><input name="max" inputMode="numeric" aria-label="Highest price" placeholder={String(facets.high)} defaultValue={f.max} /><button className="textbtn">Set price</button></div></fieldset></form>}
        {facets.rated && <fieldset><legend>Rating</legend>{[4, 3].map((r) => tick(`${r} stars and up`, f.rating === r, () => go({ ...f, rating: f.rating === r ? undefined : r })))}</fieldset>}
        {(facets.soldOut || facets.offers) && <fieldset><legend>Show only</legend>{facets.soldOut && tick("In stock", f.stock, () => go({ ...f, stock: !f.stock }))}{facets.offers && tick("On offer", f.offer, () => go({ ...f, offer: !f.offer }))}</fieldset>}
        {open && <div className="filter-foot">{n > 0 && <button type="button" className="textbtn" onClick={() => go(cleared(f))}>Clear all</button>}<button type="button" className="btn" onClick={() => setOpen(false)}>{total ? `Show ${total} ${total === 1 ? "piece" : "pieces"}` : "Nothing matches"}</button></div>}
      </div>
      <div className="shop-list" aria-busy={busy}>
        {on.length > 0 && <ul className="on" aria-label="Filters in use">{on.map(([label, next]) => <li key={label}><button type="button" aria-label={`Remove ${label}`} onClick={() => go(next)}>{label}<Close /></button></li>)}<li><button type="button" className="textbtn" onClick={() => go(cleared(f))}>Clear filters</button></li></ul>}
        {children}
      </div>
    </div>
  );
}
