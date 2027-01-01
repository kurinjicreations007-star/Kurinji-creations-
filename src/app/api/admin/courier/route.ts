import { getDetails } from "@/lib/contact";
import { tellPeople } from "@/lib/messages";
import { admin, asPerson, body, handle, HttpError, isId, json, needStaff, rpc } from "@/lib/server";
import { askPickup, assignCourier, canBook, createOrder, forgetSignIn, makeLabel, signIn } from "@/lib/shiprocket";

export const maxDuration = 60;
type Booking = { provider_shipment_id: string | null; awb: string | null; courier: string | null };
type Found = Parameters<typeof createOrder>[1] & { payment_status: string; store_order_items: (Parameters<typeof createOrder>[2][number] & { status: string })[] };

/** Books a packed order with Shiprocket, then marks it as sent. Each step is written down, so trying again after a failure goes on from there. */
export const POST = handle(async (req) => {
  await needStaff(req, "fulfil", "Your role does not allow sending parcels.");
  if (!canBook()) throw new HttpError(503, "Shiprocket is not connected. Enter the courier by hand.");
  const b = await body(req), id = b.id, n = (k: string, max: number, name: string) => { const v = Number(b[k]); if (!(v > 0 && v <= max)) throw new HttpError(400, `Check the ${name}.`); return v; };
  if (!isId(id)) throw new HttpError(400, "That order was not found.");
  const parcel = { weight: n("weight", 30_000, "weight"), length: n("length", 200, "length"), breadth: n("breadth", 200, "width"), height: n("height", 200, "height") };
  const [o] = await admin<Found[]>(`store_orders?id=eq.${id}&select=order_number,created_at,customer_name,phone,email,shipping_address,payment_method,payment_status,total_paise,store_order_items(id,product_id,name,variant_title,quantity,net_paise,hsn_code,status)`);
  const live = o?.store_order_items.filter((i) => i.status !== "cancelled") ?? [];
  if (!live.length || live.some((i) => i.status !== "packed")) throw new HttpError(409, "Pack every piece first.");
  const claimed = await rpc<Booking | null>("claim_booking", { p_order: id });
  if (!claimed) throw new HttpError(409, "Someone is booking this parcel right now. Wait a moment, then refresh.");
  const keep = (change: object) => admin(`courier_bookings?order_id=eq.${id}`, { method: "PATCH", body: change });
  try {
    const token = await signIn();
    let shipment = claimed.provider_shipment_id, awb = claimed.awb, courier = claimed.courier;
    if (!shipment) { const made = await createOrder(token, o, live, parcel, (await getDetails()).email); shipment = made.shipment; await keep({ provider_order_id: made.order, provider_shipment_id: shipment }); }
    if (!awb) { const given = await assignCourier(token, shipment); awb = given.awb; courier = given.courier; await keep({ awb, courier }); }
    await asPerson(req, "create_shipment", { p_items: live.map((i) => i.id), p_courier: courier, p_tracking: awb, p_url: `https://shiprocket.co/tracking/${encodeURIComponent(awb)}` });
    // The parcel is booked. These two can also be done in Shiprocket, so a problem here does not undo it.
    const [label, pickup] = await Promise.all([makeLabel(token, shipment).catch((e) => { console.error(e); return null; }), askPickup(token, shipment).then(() => true, (e) => { console.error(e); return false; })]);
    await keep({ label_url: label, error: pickup ? null : "Ask for the pickup in Shiprocket", busy_since: null });
    tellPeople();
    return json({ courier, awb, label, pickup });
  } catch (e) {
    forgetSignIn();
    await keep({ busy_since: null, error: e instanceof HttpError ? e.message : "Something went wrong" }).catch(() => undefined);
    throw e;
  }
});
