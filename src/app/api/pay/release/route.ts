import { refreshPieces } from "@/lib/refresh";
import { body, handle, HttpError, json, limit, openOrder, rpc } from "@/lib/server";

/** The customer chose not to pay: the held stock and coupon go back at once. */
export const POST = handle(async (req) => {
  const b = await body(req);
  await limit(req, "resume", 30, 600);
  const o = await openOrder(b.id, b.token);
  if (o.upi_ref) throw new HttpError(409, "We are looking for your payment, so this order cannot be cancelled here. Write to us on WhatsApp.");
  const released = await rpc("release_unpaid_order", { p_order: o.id, p_note: "Cancelled by the customer before payment" });
  refreshPieces();
  return json({ released });
});
