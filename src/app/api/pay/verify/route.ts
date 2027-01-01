import { tellPeople } from "@/lib/messages";
import { confirmPayment, getPayment, signed } from "@/lib/razorpay";
import { body, handle, HttpError, json, limit, openOrder, str } from "@/lib/server";

/** The browser says the payment worked. That is checked twice: Razorpay's signature, then Razorpay itself. */
export const POST = handle(async (req) => {
  const b = await body(req), ref = str(b.razorpay_order_id, 60), id = str(b.razorpay_payment_id, 60), signature = str(b.razorpay_signature, 64);
  await limit(req, "verify", 30, 600);
  const o = await openOrder(b.id, b.token);
  if (!ref || o.razorpay_order_id !== ref || !signed(process.env.RAZORPAY_KEY_SECRET ?? "", `${ref}|${id}`, signature)) throw new HttpError(400, "This payment could not be verified.");
  const p = await getPayment(id);
  if (p.order_id !== ref) throw new HttpError(400, "This payment belongs to another order.");
  if ((await confirmPayment(o, p, signature)) !== "paid") throw new HttpError(409, "The bank has not finished this payment yet.");
  tellPeople();
  return json({ ok: true });
});
