import { phoneDigits } from "@/lib/order";
import { bagItems, body, handle, json, limit, rpc, str, userOf } from "@/lib/server";

/** Current prices, discount and delivery charge for a bag. Placing the order uses the same database function. */
export const POST = handle(async (req) => {
  const b = await body(req), items = bagItems(b.items), phone = phoneDigits(str(b.phone, 20));
  // Codes are guessable, so trying them is limited more tightly than looking at prices.
  await limit(req, b.coupon ? "coupon" : "quote", b.coupon ? 120 : 300, 600);
  await rpc("expire_unpaid_orders", {});
  return json(await rpc("price_cart", { p: { items, coupon: str(b.coupon, 40), pincode: str(b.pincode, 10), delivery: b.delivery === "express" ? "express" : "standard", payment_method: b.payment_method === "cod" ? "cod" : "razorpay" }, p_user: b.coupon ? await userOf(req) : null, p_phone: /^[6-9]\d{9}$/.test(phone) ? phone : null }));
});
