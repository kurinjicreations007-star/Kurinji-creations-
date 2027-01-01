"use client";
import { useMemo, useSyncExternalStore } from "react";
import { usePieces } from "@/components/pieces-provider";
import type { Piece, Variant } from "@/data/shop";

/** The bag, saved pieces and recent looks live in this browser. Prices are never stored: they always come from the shop.
 *  `option` is the id of the size or colour chosen. */
export type Line = { slug: string; option?: string; qty: number };
/** The private link to an order placed from this browser. */
export type Placed = { id: string; token: string; number: number };
type Saved = { bag: Line[]; later: Line[]; saved: string[]; seen: string[]; searches: string[]; pin: string; coupon: string; orders: Placed[]; /** The account whose saved pieces these are. */ owner: string };
const KEY = "kurinji-v1", empty: Saved = { bag: [], later: [], saved: [], seen: [], searches: [], pin: "", coupon: "", orders: [], owner: "" };
export const MAX_QTY = 10;
let state: Saved | null = null;
const listeners = new Set<() => void>();

function clean(raw: unknown): Saved {
  const r = (raw ?? {}) as Partial<Saved>;
  const list = (v: unknown) => { const out: Line[] = []; for (const l of Array.isArray(v) ? v : []) {
    const qty = Math.floor(Number(l?.qty));
    if (typeof l?.slug === "string" && qty > 0) out.push({ slug: l.slug, option: typeof l.option === "string" ? l.option : undefined, qty: Math.min(qty, MAX_QTY) });
  } return out; };
  const strings = (v: unknown) => (Array.isArray(v) ? v : []).filter((s): s is string => typeof s === "string");
  return { bag: list(r.bag), later: list(r.later), pin: /^\d{6}$/.test(r.pin ?? "") ? r.pin! : "", coupon: typeof r.coupon === "string" ? r.coupon.slice(0, 40) : "",
    orders: (Array.isArray(r.orders) ? r.orders : []).filter((o) => typeof o?.id === "string" && typeof o.token === "string" && Number(o.number)).slice(0, 5),
    owner: typeof r.owner === "string" ? r.owner : "", saved: strings(r.saved), seen: strings(r.seen).slice(0, 12), searches: strings(r.searches).slice(0, 6) };
}
/** The piece and choice a bag line stands for, or nothing if it is gone or sold out. Bags from before sizes had ids hold the size itself. */
function available(l: Line, pieces: Piece[]): { piece: Piece; variant?: Variant; price: number; stock: number } | undefined {
  const piece = pieces.find((x) => x.slug === l.slug);
  if (!piece) return;
  const variant = piece.variants.find((v) => v.id === l.option || v.size === l.option);
  if (piece.variants.length ? !variant : l.option) return;
  const { price, stock } = variant ?? piece;
  return stock > 0 ? { piece, variant, price, stock } : undefined;
}
/** What was chosen, in words: “Ring size (Indian): 14”. */
export const choiceText = (piece: Piece, v?: Variant) => v ? [v.colour && `Colour: ${v.colour}`, v.size && `${piece.sizeLabel}: ${v.size}`].filter(Boolean).join(", ") : "";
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
export const emptyBag = () => write({ ...read(), bag: [], coupon: "" });
/** Takes a line out of the bag and keeps it below, or puts it back. */
export const keepForLater = (line: Line) => { const s = read(), l = s.bag.find((x) => same(x, line.slug, line.option)); if (l) write({ ...s, bag: s.bag.filter((x) => x !== l), later: [l, ...s.later.filter((x) => !same(x, l.slug, l.option))] }); };
export const dropLater = (line: Line) => { const s = read(); write({ ...s, later: s.later.filter((x) => !same(x, line.slug, line.option)) }); };
export const backToBag = (line: Line) => { dropLater(line); addToBag(line.slug, line.option, line.qty); };
export const setPin = (pin: string) => { if (read().pin !== pin) write({ ...read(), pin }); };
export const setCoupon = (coupon: string) => write({ ...read(), coupon });
export const rememberOrder = (o: Placed) => { const s = read(); write({ ...s, orders: [o, ...s.orders.filter((x) => x.id !== o.id)].slice(0, 5) }); };
export const forgetOrder = (id: string) => write({ ...read(), orders: read().orders.filter((o) => o.id !== id) });
export const savedNow = () => read();
export const setSaved = (owner: string, saved: string[]) => write({ ...read(), owner, saved });
/** After signing out, nothing from the account stays on this device. */
export const forgetAccount = () => { if (read().owner) write({ ...read(), owner: "", saved: [] }); };
export const toggleSaved = (slug: string) => {
  const s = read();
  write({ ...s, saved: s.saved.includes(slug) ? s.saved.filter((x) => x !== slug) : [slug, ...s.saved] });
};

export const markSeen = (slug: string) => { const s = read(); if (s.seen[0] !== slug) write({ ...s, seen: [slug, ...s.seen.filter((x) => x !== slug)].slice(0, 12) }); };
export const rememberSearch = (q: string) => { const s = read(); write({ ...s, searches: [q, ...s.searches.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6) }); };
export const forgetSearches = () => write({ ...read(), searches: [] });

export function useStore() {
  const s = useSyncExternalStore(subscribe, read, () => empty);
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const pieces = usePieces();
  return useMemo(() => {
    const full = (list: Line[]) => list.flatMap((l) => { const a = available(l, pieces); return a ? [{ ...l, ...a, qty: Math.min(l.qty, a.stock), choice: choiceText(a.piece, a.variant) }] : []; });
    const lines = full(s.bag);
    const bySlug = (list: string[]) => list.flatMap((x) => pieces.find((p) => p.slug === x) ?? []);
    return { ready, lines, later: full(s.later), pin: s.pin, coupon: s.coupon, orders: s.orders, savedPieces: bySlug(s.saved), saved: s.saved, seen: bySlug(s.seen), searches: s.searches, gone: s.bag.length - lines.length, count: lines.reduce((n, l) => n + l.qty, 0), total: lines.reduce((n, l) => n + l.qty * l.price, 0) };
  }, [s, ready, pieces]);
}
