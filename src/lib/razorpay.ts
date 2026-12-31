import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { admin, rpc, type OrderRow } from "./server";

/** Tests point this at a stand-in on the same machine. Any other host is ignored. */
function base() {
  const other = process.env.RAZORPAY_API_BASE;
  return other && process.env.VERCEL_ENV !== "production" && new URL(other).hostname === "127.0.0.1" ? other : "https://api.razorpay.com/v1";
}
export const canPayOnline = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

async function call<T>(path: string, body?: object, headers: Record<string, string> = {}): Promise<T> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch(base() + path, { method: body ? "POST" : "GET", headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", ...headers }, body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay answered ${res.status}`);
  return data;
}
export function signed(secret: string, message: string, signature: unknown) {
  if (!secret || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return timingSafeEqual(createHmac("sha256", secret).update(message).digest(), Buffer.from(signature, "hex"));
}
export type Payment = { id: string; order_id: string; amount: number; currency: string; status: string };

export const createPayment = async (o: { id: string; order_number: number; total_paise: number }) => (await call<{ id: string }>("/orders", { amount: o.total_paise, currency: "INR", receipt: String(o.order_number), notes: { order_id: o.id } })).id;
/** Asks Razorpay itself what happened, and collects a payment that is only authorised. */
export async function getPayment(id: string) {
  const at = `/payments/${encodeURIComponent(id)}`, p = await call<Payment>(at);
  return p.status === "authorized" ? call<Payment>(`${at}/capture`, { amount: p.amount, currency: p.currency }) : p;
}
/** The key makes a repeated request return the first refund instead of paying twice. */
export const refund = (paymentId: string, amount: number, id: string) => call<{ id: string; status: string }>(`/payments/${encodeURIComponent(paymentId)}/refund`, { amount, speed: "normal", notes: { refund_id: id }, receipt: id }, { "X-Refund-Idempotency": id });

/** The only way an order becomes paid. The browser's answer and Razorpay's own message both end here, and repeating it is safe. */
export async function confirmPayment(o: { id: string; total_paise: number }, p: Payment, signature: string | null): Promise<"paid" | "waiting" | "wrong amount"> {
  if (p.status !== "captured") return "waiting";
  if (p.currency !== "INR" || p.amount !== o.total_paise) { console.error("Payment does not match the order", o.id, p.id); return "wrong amount"; }
  await rpc("confirm_paid_order_and_decrement_stock", { p_order_id: o.id, p_payment_id: p.id, p_signature: signature });
  return "paid";
}
export const noteFailure = async (orderId: string, p: Payment, why: string) => {
  await admin("payment_transactions?on_conflict=provider,kind,provider_ref", { body: { order_id: orderId, provider: "razorpay", kind: "failed", provider_ref: p.id, amount_paise: p.amount, detail: why.slice(0, 300) }, prefer: "resolution=ignore-duplicates" });
  await admin(`store_orders?id=eq.${orderId}&payment_status=eq.pending`, { method: "PATCH", body: { payment_status: "failed" } });
};
export const payDetails = (o: Pick<OrderRow, "razorpay_order_id" | "total_paise" | "customer_name" | "email" | "phone">) => ({ key: process.env.RAZORPAY_KEY_ID!, order_id: o.razorpay_order_id!, amount: o.total_paise, name: o.customer_name, email: o.email ?? "", contact: `+91${o.phone}` });
