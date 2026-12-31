import { revalidateTag } from "next/cache";
import { piecesTag } from "@/lib/pieces";
import { body, handle, json, limit, openOrder, rpc } from "@/lib/server";

/** The customer chose not to pay: the held stock and coupon go back at once. */
export const POST = handle(async (req) => {
  const b = await body(req);
  await limit(req, "resume", 30, 600);
  const o = await openOrder(b.id, b.token);
  const released = await rpc("release_unpaid_order", { p_order: o.id, p_note: "Cancelled by the customer before payment" });
  revalidateTag(piecesTag, { expire: 0 });
  return json({ released });
});
