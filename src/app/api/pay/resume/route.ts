import { payDetails } from "@/lib/razorpay";
import { body, handle, HttpError, json, limit, openOrder } from "@/lib/server";

/** Opens the payment page again for an order whose pieces are still held. */
export const POST = handle(async (req) => {
  const b = await body(req);
  await limit(req, "resume", 30, 600);
  const o = await openOrder(b.id, b.token);
  if (o.payment_status === "paid") return json({ paid: true });
  if (!["pending", "failed"].includes(o.payment_status) || !o.stock_held || !o.razorpay_order_id || (o.hold_expires_at && new Date(o.hold_expires_at) < new Date())) throw new HttpError(409, "The time to pay for this order is over. Add the pieces to your bag again.");
  return json({ pay: payDetails(o) });
});
