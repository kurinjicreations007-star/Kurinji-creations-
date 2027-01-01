import "server-only";
import { HttpError, serviceUrl } from "./server";

export const canBook = () => !!(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD && process.env.SHIPROCKET_PICKUP);
const base = () => serviceUrl("SHIPROCKET_API_BASE", "https://apiv2.shiprocket.in/v1/external");

async function call<T>(path: string, body: object, token?: string): Promise<T> {
  let res: Response;
  try { res = await fetch(base() + path, { method: "POST", headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(20_000) }); }
  catch { throw new HttpError(502, "Shiprocket did not answer. Look in Shiprocket before you try again."); }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const detail = data?.errors && typeof data.errors === "object" ? Object.values(data.errors).flat().join(" ") : "";
  throw new HttpError(502, `Shiprocket: ${String(detail || data?.message || `answered ${res.status}`).slice(0, 250)}`);
}
// The sign-in lasts ten days. It is kept for one, and only in this server's memory.
let kept: { token: string; until: number; email: string } | undefined;
export async function signIn() {
  const email = process.env.SHIPROCKET_EMAIL!;
  if (kept && kept.until > Date.now() && kept.email === email) return kept.token;
  const { token } = await call<{ token?: string }>("/auth/login", { email, password: process.env.SHIPROCKET_PASSWORD });
  if (!token) throw new HttpError(502, "Shiprocket did not accept the sign-in.");
  kept = { token, until: Date.now() + 864e5, email };
  return token;
}
export const forgetSignIn = () => { kept = undefined; };

export type Parcel = { weight: number; length: number; breadth: number; height: number };
type Line = { id: string; product_id: string | null; name: string; variant_title: string | null; quantity: number; net_paise: number; hsn_code: string | null };
type Order = { order_number: number; created_at: string; customer_name: string; phone: string; email: string | null; shipping_address: { line1?: string; line2?: string; city?: string; state?: string; pincode?: string }; payment_method: string; total_paise: number };

export async function createOrder(token: string, o: Order, lines: Line[], p: Parcel, shopEmail: string) {
  const [name, ...rest] = o.customer_name.trim().split(/\s+/), a = o.shipping_address, email = o.email || shopEmail;
  if (!email) throw new HttpError(409, "Shiprocket needs an email address. Add the shop's email under Shop details.");
  if (!a.pincode || !a.line1) throw new HttpError(409, "This order has no full address. Book it by hand.");
  // The whole amount goes in as the sub total, with no extra charges beside it, so cash on delivery collects exactly what the order says.
  const r = await call<{ order_id?: number; shipment_id?: number; message?: string }>("/orders/create/adhoc", {
    order_id: String(o.order_number), order_date: new Date(new Date(o.created_at).getTime() + 5.5 * 36e5).toISOString().slice(0, 16).replace("T", " "), pickup_location: process.env.SHIPROCKET_PICKUP,
    billing_customer_name: name, billing_last_name: rest.join(" "), billing_address: a.line1, billing_address_2: a.line2 ?? "", billing_city: a.city, billing_pincode: a.pincode, billing_state: a.state, billing_country: "India", billing_email: email, billing_phone: o.phone, shipping_is_billing: true,
    order_items: lines.map((l) => ({ name: [l.name, l.variant_title].filter(Boolean).join(", "), sku: l.product_id ?? l.id, units: l.quantity, selling_price: Math.round(l.net_paise / l.quantity) / 100, ...(l.hsn_code && { hsn: l.hsn_code }) })),
    payment_method: o.payment_method === "cod" ? "COD" : "Prepaid", sub_total: o.total_paise / 100, length: p.length, breadth: p.breadth, height: p.height, weight: p.weight / 1000,
  }, token);
  if (!r.shipment_id) throw new HttpError(502, `Shiprocket: ${r.message ?? "the order was not accepted"}`);
  return { order: String(r.order_id ?? ""), shipment: String(r.shipment_id) };
}
export async function assignCourier(token: string, shipment: string) {
  type Given = { awb_code?: string; courier_name?: string };
  const r = await call<{ awb_assign_status?: number; message?: string; response?: { data?: Given | string } }>("/courier/assign/awb", { shipment_id: shipment }, token), d = r.response?.data;
  if (typeof d !== "object" || !d.awb_code) throw new HttpError(502, `Shiprocket has the order but no courier took it: ${String((typeof d === "string" && d) || r.message || "check your Shiprocket balance").slice(0, 200)}. Press the button again after you have fixed it.`);
  return { awb: String(d.awb_code), courier: d.courier_name || "Shiprocket" };
}
export const askPickup = (token: string, shipment: string) => call("/courier/generate/pickup", { shipment_id: [shipment] }, token);
export const makeLabel = async (token: string, shipment: string) => { const { label_url } = await call<{ label_url?: string }>("/courier/generate/label", { shipment_id: [shipment] }, token); return label_url?.startsWith("https://") ? label_url : null; };
