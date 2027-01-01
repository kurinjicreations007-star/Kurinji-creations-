"use client";
import { shop } from "@/data/shop";

/** Visitor statistics through Google and Meta. Nothing here does anything until the visitor has allowed it. */
type Fbq = ((...a: unknown[]) => void) & { disablePushState?: boolean };
declare global { interface Window { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; fbq?: Fbq; kcAsk?: () => void } }
const KEY = "kurinji-stats";
export const choice = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const choose = (v: "yes" | "no") => { try { localStorage.setItem(KEY, v); } catch { /* asked again next time */ } };
/** Pages about one person or one order. Their addresses can hold a private link, so the scripts are never on them. */
export const isPrivate = (path: string) => /^\/(order|account|admin)(\/|$)/.test(path);

export type Thing = { id: string; name: string; price: number; quantity?: number; type?: string };
const names = { view: ["view_item", "ViewContent"], bag: ["add_to_cart", "AddToCart"], checkout: ["begin_checkout", "InitiateCheckout"], purchase: ["purchase", "Purchase"], search: ["search", "Search"], whatsapp: ["generate_lead", "Lead"] } as const;
/** The address without anything after the question mark. */
const place = () => ({ page_location: shop.url + location.pathname, page_referrer: "" });
const on = () => choice() === "yes" && !isPrivate(location.pathname);

export function page() { if (!on()) return; window.gtag?.("event", "page_view", { ...place(), page_title: document.title }); window.fbq?.("track", "PageView"); }
export function track(kind: keyof typeof names, things: Thing[] = [], more: { value?: number; order?: number; words?: string } = {}) {
  if (!on()) return;
  const [google, meta] = names[kind], value = more.value ?? things.reduce((n, t) => n + t.price * (t.quantity ?? 1), 0);
  const money = things.length ? { currency: "INR", value } : {};
  window.gtag?.("event", google, { ...place(), ...money, ...(things.length && { items: things.map((t) => ({ item_id: t.id, item_name: t.name, price: t.price, quantity: t.quantity ?? 1, ...(t.type && { item_category: t.type }) })) }), ...(more.order && { transaction_id: String(more.order) }), ...(more.words && { search_term: more.words }) });
  window.fbq?.("track", meta, { ...money, ...(things.length && { content_type: "product", content_ids: things.map((t) => t.id) }), ...(more.words && { search_string: more.words }) }, ...(more.order ? [{ eventID: `order-${more.order}` }] : []));
}
/** A short wait, so the last message gets out before the page changes. */
export const settle = () => (window.gtag || window.fbq) && on() ? new Promise((r) => setTimeout(r, 600)) : Promise.resolve();
