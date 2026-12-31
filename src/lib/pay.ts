"use client";
export type PayDetails = { key: string; order_id: string; amount: number; name: string; email: string; contact: string };
type Result = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
declare global { interface Window { Razorpay?: new (options: object) => { open: () => void } } }

export async function post<T>(url: string, data: object, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try { res = await fetch(url, { method: "POST", headers, body: JSON.stringify(data) }); } catch { throw new Error("No connection. Check your internet and try again."); }
  const answer = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(answer.error ?? "Something went wrong. Please try again.");
  return answer;
}
const load = () => new Promise<void>((ok, bad) => {
  if (window.Razorpay) return ok();
  const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js";
  s.onload = () => ok(); s.onerror = () => { s.remove(); bad(new Error("The payment page could not be loaded. Check your internet and try again.")); };
  document.head.append(s);
});
/** Opens Razorpay. "paid" only after our server has checked the payment; "waiting" means the bank or our server has not confirmed it yet. */
export async function pay(id: string, token: string, d: PayDetails): Promise<"paid" | "waiting" | "closed"> {
  await load();
  return new Promise((done) => new window.Razorpay!({
    key: d.key, order_id: d.order_id, amount: d.amount, currency: "INR", name: "Kurinji Creations", theme: { color: "#1b45b8" }, prefill: { name: d.name, email: d.email, contact: d.contact },
    // If this check fails, Razorpay's own message to the server still confirms the order.
    handler: (r: Result) => post("/api/pay/verify", { id, token, razorpay_order_id: r.razorpay_order_id, razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature }).then(() => done("paid"), () => done("waiting")),
    modal: { ondismiss: () => done("closed") },
  }).open());
}
