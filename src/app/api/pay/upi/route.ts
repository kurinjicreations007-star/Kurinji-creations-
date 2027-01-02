import { tellPeople } from "@/lib/messages";
import { body, handle, json, limit, openOrder, rpc, str } from "@/lib/server";

/** The customer paid the shop's UPI ID and gives the number of that payment. It proves nothing: staff look for the money first. */
export const POST = handle(async (req) => {
  const b = await body(req);
  await limit(req, "upi", 12, 600);
  const o = await openOrder(b.id, b.token);
  await rpc("give_upi_ref", { p_order: o.id, p_ref: str(b.reference, 40) });
  tellPeople();
  return json({ ok: true });
});
