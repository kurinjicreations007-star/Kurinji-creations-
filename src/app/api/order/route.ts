import { check, phoneDigits, type Delivery } from "@/lib/order";
import { canWhatsapp, tellPeople } from "@/lib/messages";
import { later } from "@/lib/problems";
import { refreshPieces } from "@/lib/refresh";
import { canPayOnline, createPayment, payDetails } from "@/lib/razorpay";
import { admin, bagItems, body, handle, HttpError, json, limit, rpc, str, userOf } from "@/lib/server";

type Placed = { id: string; order_number: number; total_paise: number; access_token: string; payment_method: string; razorpay_order_id?: string | null; payment_status: string };

export const POST = handle(async (req) => {
  const b = await body(req), a = (b.address ?? {}) as Record<string, unknown>, method = b.payment_method === "cod" || b.payment_method === "upi" ? b.payment_method : "razorpay";
  const d: Delivery = { name: str(a.name, 100), phone: str(a.phone, 20), email: str(a.email, 200), address: str(a.address, 300), city: str(a.city, 80), state: str(a.state, 60), pin: str(a.pin, 10), note: str(b.note, 400) };
  const wrong = Object.values(check(d))[0];
  if (wrong) throw new HttpError(400, wrong);
  const key = str(b.key, 80), items = bagItems(b.items);
  if (key.length < 16 || !items.length || !Number.isInteger(b.expected)) throw new HttpError(400, "The order could not be read. Refresh the page and try again.");
  await limit(req, "order", 20, 900);
  if (method === "razorpay" && !canPayOnline()) throw new HttpError(503, "Online payment is not available right now.");
  // Stock held for payments nobody finished goes back first, so it can be bought now.
  const user = await userOf(req);
  await rpc("expire_unpaid_orders", {});
  const o = await rpc<Placed>("place_order", { p_user: user, p_verified_phone: null, p: {
    idempotency_key: key, items, payment_method: method, coupon: str(b.coupon, 40), delivery: b.delivery === "express" ? "express" : "standard", note: d.note, expected_total_paise: b.expected,
    // A ticked box is the permission to write on WhatsApp, kept with the order.
    address: { ...(b.whatsapp === true && canWhatsapp() && { whatsapp: true }), name: d.name, phone: phoneDigits(d.phone), email: d.email, line1: d.address, city: d.city, state: d.state, pincode: d.pin },
  } });
  refreshPieces(); // the shop shows the new stock
  const base = { id: o.id, token: o.access_token, number: o.order_number, total: o.total_paise, mine: !!user };
  if (o.payment_method === "cod" || o.payment_status === "paid") { tellPeople(); return json({ ...base, placed: true }); }
  if (o.payment_method === "upi") return json({ ...base, placed: false, upi: true }); // the order page shows the code
  let ref = o.razorpay_order_id;
  if (!ref) {
    try {
      ref = await createPayment(o);
      await admin(`store_orders?id=eq.${o.id}`, { method: "PATCH", body: { razorpay_order_id: ref } });
    } catch (e) {
      later("/api/order", e);
      await rpc("release_unpaid_order", { p_order: o.id, p_note: "The payment page could not be opened" });
      throw new HttpError(502, "The payment page could not be opened. You have not been charged. Please try again.");
    }
  }
  return json({ ...base, placed: false, pay: payDetails({ razorpay_order_id: ref, total_paise: o.total_paise, customer_name: d.name, email: d.email, phone: phoneDigits(d.phone) }) });
});
