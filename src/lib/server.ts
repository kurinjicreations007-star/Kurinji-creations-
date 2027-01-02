import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { later } from "./problems";
import { supabaseKey, supabaseUrl } from "./supabase";

/** Everything here uses the secret key, so it runs only on the server. Without the key the shop still works and takes orders on WhatsApp. */
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";
export const canTakeOrders = () => !!secret();

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** One request to the database. Its own messages written for people (P0001, KC001) are passed on; anything else stays in the log. */
export async function admin<T = unknown>(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<T> {
  const key = secret();
  if (!key) throw new HttpError(503, "Online ordering is not set up yet. Please order on WhatsApp.");
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"), cache: "no-store", signal: AbortSignal.timeout(15_000),
    headers: { apikey: key, ...(key.startsWith("eyJ") && { authorization: `Bearer ${key}` }), "content-type": "application/json", ...(init.prefer && { prefer: init.prefer }) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text(), data = text ? JSON.parse(text) : null;
  if (res.ok) return data as T;
  if (data?.code === "P0001" || data?.code === "KC001") throw new HttpError(409, data.message);
  throw new Error(`Database ${res.status} on ${path.split("?")[0]}: ${data?.code} ${data?.message}`);
}
export const rpc = <T = unknown>(name: string, args: object) => admin<T>(`rpc/${name}`, { body: args });

/** Turns every failure into one short message, and never shows anything internal. */
export const handle = (fn: (req: Request) => Promise<Response>) => async (req: Request) => {
  try { return await fn(req); } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return json({ error: "The request could not be read." }, 400);
    later(new URL(req.url).pathname, e);
    return json({ error: "Something went wrong on our side. Please try again." }, 500);
  }
};

/** Counted in the database, so the limit holds across server instances. The address is stored only as a hash. */
export async function limit(req: Request, action: string, max: number, seconds: number) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const ok = await rpc<boolean>("hit_rate_limit", { p_key: `${action}:${createHash("sha256").update(ip).digest("hex").slice(0, 24)}`, p_max: max, p_seconds: seconds });
  if (!ok) throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");
}

export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export async function body(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > 40_000) throw new HttpError(413, "That request is too long.");
  const b = JSON.parse(text);
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new HttpError(400, "The request could not be read.");
  return b;
}
/** Only ids and quantities are taken from the browser. Every price comes from the database. */
export function bagItems(v: unknown) {
  if (!Array.isArray(v) || v.length > 50) throw new HttpError(400, "Your bag could not be read.");
  return v.map((i) => {
    const q = Number(i?.quantity);
    if (!isId(i?.product_id) || (i.variant_id != null && !isId(i.variant_id)) || !Number.isInteger(q) || q < 1 || q > 10) throw new HttpError(400, "Your bag could not be read.");
    return { product_id: i.product_id, variant_id: i.variant_id ?? null, quantity: q };
  });
}

/** The signed-in customer behind a request, or nobody. The sign-in service checks it; a bad or old one never stops an order. */
export async function userOf(req: Request): Promise<string | null> {
  const authorization = req.headers.get("authorization") ?? "";
  if (!/^Bearer eyJ/.test(authorization)) return null;
  const user = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, authorization }, cache: "no-store", signal: AbortSignal.timeout(8_000) }).then((r) => (r.ok ? r.json() : null), () => null);
  return isId(user?.id) ? user.id : null;
}

/** Does this request come from someone on the staff who may do this? The database decides. */
export async function needStaff(req: Request, perm: string, otherwise: string) {
  const authorization = req.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ") || (await asPerson<boolean>(req, "has_perm", { p: perm }).catch(() => false)) !== true) throw new HttpError(403, otherwise);
}
/** Calls a database function with the person's own sign-in, so that their role decides and their name is recorded. */
export async function asPerson<T = unknown>(req: Request, name: string, args: object): Promise<T> {
  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: supabaseKey, authorization: req.headers.get("authorization") ?? "", "content-type": "application/json" }, body: JSON.stringify(args), cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const text = await res.text(), data = text ? JSON.parse(text) : null;
  if (res.ok) return data as T;
  if (data?.code === "P0001") throw new HttpError(409, data.message);
  if (res.status === 401 || res.status === 403) throw new HttpError(403, "Your sign-in has ended, or your role does not allow this.");
  throw new Error(`Database ${res.status} on ${name}: ${data?.code} ${data?.message}`);
}
/** Where an outside service answers. Tests point this at a stand-in on the same machine; any other host is ignored. */
export function serviceUrl(setting: string, real: string) {
  const other = process.env[setting];
  return other && process.env.VERCEL_ENV !== "production" && new URL(other).hostname === "127.0.0.1" ? other : real;
}
/** Compares a secret without giving away, by its timing, how much of it was right. */
export function sameSecret(given: string | null, secret: string | undefined) {
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return !!secret && !!given && timingSafeEqual(hash(given), hash(secret));
}

export type OrderRow = {
  id: string; order_number: number; access_token: string; created_at: string; status: string; payment_status: string; payment_method: string; customer_name: string; phone: string; email: string | null; address: string; customer_note: string | null;
  subtotal_paise: number; discount_paise: number; coupon_code: string | null; shipping_paise: number; cod_fee_paise: number; total_paise: number;
  delivery_option: string; estimate_min: string | null; estimate_max: string | null; stock_held: boolean; hold_expires_at: string | null; razorpay_order_id: string | null; upi_ref: string | null; upi_refused: boolean;
};
/** An order opens only with its private link: both the id and the token must match. */
export async function openOrder(id: unknown, token: unknown) {
  if (!isId(id) || !isId(token)) throw new HttpError(404, "We could not find this order.");
  const [order] = await admin<OrderRow[]>(`store_orders?id=eq.${id}&access_token=eq.${token}&select=*`);
  if (!order) throw new HttpError(404, "We could not find this order.");
  return order;
}
