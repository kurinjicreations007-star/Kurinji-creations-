import { tellPeople } from "@/lib/messages";
import { confirmPayment, noteFailure, signed, type Payment } from "@/lib/razorpay";
import { later } from "@/lib/problems";
import { admin, isId, json, rpc } from "@/lib/server";

/** Razorpay calls this even if the customer closes the browser. A 5xx answer makes it try again, and every step is safe to repeat. */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "", raw = await req.text();
  if (!secret) return json({ error: "Webhook is not configured." }, 503);
  if (!signed(secret, raw, req.headers.get("x-razorpay-signature"))) return json({ error: "Invalid signature." }, 400);
  try {
    const { event, payload } = JSON.parse(raw), back = payload?.refund?.entity, p: (Payment & { error_description?: string }) | undefined = payload?.payment?.entity;
    if (event === "refund.processed" || event === "refund.failed") {
      const id = back?.notes?.refund_id, ok = event === "refund.processed";
      if (isId(id)) await rpc("settle_refund", { p_id: id, p_ok: ok, p_ref: back.id, p_error: ok ? null : "The bank rejected the refund" });
      tellPeople(); return json({ received: true });
    }
    if (!p?.order_id) return json({ received: true });
    const [o] = await admin<{ id: string; total_paise: number }[]>(`store_orders?razorpay_order_id=eq.${encodeURIComponent(p.order_id)}&select=id,total_paise`);
    if (!o) return json({ received: true });
    // After a failure the stock stays held until the time to pay is over, so the customer can try another way.
    if (event === "payment.failed") await noteFailure(o.id, p, p.error_description ?? "");
    else if (event === "payment.captured" || event === "order.paid") await confirmPayment(o, p, null);
    tellPeople();
    return json({ received: true });
  } catch (e) { later("/api/pay/webhook", e); return json({ error: "Not processed." }, 500); }
}
