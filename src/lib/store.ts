"use client";
import { useMemo, useSyncExternalStore } from "react";
import { usePieces } from "@/components/pieces-provider";
import type { Piece } from "@/data/shop";

/** The bag and saved pieces live in this browser. Prices are never stored: they always come from the shop. */
export type Line = { slug: string; option?: string; qty: number };
type Saved = { bag: Line[]; saved: string[] };
const KEY = "kurinji-v1", empty: Saved = { bag: [], saved: [] };
export const MAX_QTY = 10;
let state: Saved | null = null;
const listeners = new Set<() => void>();

function clean(raw: unknown): Saved {
  const r = (raw ?? {}) as Partial<Saved>, bag: Line[] = [];
  for (const l of Array.isArray(r.bag) ? r.bag : []) {
    const qty = Math.floor(Number(l?.qty));
    if (typeof l?.slug === "string" && qty > 0) bag.push({ slug: l.slug, option: typeof l.option === "string" ? l.option : undefined, qty: Math.min(qty, MAX_QTY) });
  }
  return { bag, saved: (Array.isArray(r.saved) ? r.saved : []).filter((s) => typeof s === "string") };
}
/** The piece a bag line stands for, or nothing if it is gone, sold out or the size no longer exists. */
const available = (l: Line, pieces: Piece[]) => { const p = pieces.find((x) => x.slug === l.slug); return p && !p.soldOut && (p.options ? p.options.values.includes(l.option ?? "") : !l.option) ? p : undefined; };
const load = (): Saved => { try { return clean(JSON.parse(localStorage.getItem(KEY) ?? "{}")); } catch { return empty; } };
const read = () => (state ??= load());
const emit = () => listeners.forEach((l) => l());
function write(next: Saved) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private browsing: keep it for this visit */ }
  emit();
}
function subscribe(l: () => void) {
  const other = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { state = null; l(); } };
  listeners.add(l); window.addEventListener("storage", other);
  return () => { listeners.delete(l); window.removeEventListener("storage", other); };
}
const same = (a: Line, slug: string, option?: string) => a.slug === slug && a.option === option;

export const addToBag = (slug: string, option: string | undefined, qty: number) => {
  const s = read(), old = s.bag.find((l) => same(l, slug, option));
  write({ ...s, bag: old
    ? s.bag.map((l) => (l === old ? { ...l, qty: Math.min(l.qty + qty, MAX_QTY) } : l))
    : [...s.bag, { slug, option, qty: Math.min(qty, MAX_QTY) }] });
};
export const setQty = (line: Line, qty: number) => {
  const s = read();
  write({ ...s, bag: qty < 1 ? s.bag.filter((l) => !same(l, line.slug, line.option)) : s.bag.map((l) => (same(l, line.slug, line.option) ? { ...l, qty: Math.min(qty, MAX_QTY) } : l)) });
};
export const clearUnavailable = (pieces: Piece[]) => write({ ...read(), bag: read().bag.filter((l) => available(l, pieces)) });
export const emptyBag = () => write({ ...read(), bag: [] });
export const toggleSaved = (slug: string) => {
  const s = read();
  write({ ...s, saved: s.saved.includes(slug) ? s.saved.filter((x) => x !== slug) : [slug, ...s.saved] });
};

export function useStore() {
  const s = useSyncExternalStore(subscribe, read, () => empty);
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const pieces = usePieces();
  return useMemo(() => {
    const lines = s.bag.flatMap((l) => { const piece = available(l, pieces); return piece ? [{ ...l, piece }] : []; });
    const savedPieces = s.saved.flatMap((x) => pieces.find((p) => p.slug === x) ?? []);
    return { ready, lines, savedPieces, saved: s.saved, gone: s.bag.length - lines.length, count: lines.reduce((n, l) => n + l.qty, 0), total: lines.reduce((n, l) => n + l.qty * l.piece.price, 0) };
  }, [s, ready, pieces]);
}
