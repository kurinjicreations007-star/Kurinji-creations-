import { tellPeople } from "@/lib/messages";
import { canPayOnline, refund } from "@/lib/razorpay";
import { admin, body, handle, HttpError, isId, json, needStaff, rpc, str } from "@/lib/server";

/** Sends one refund. A person starts every refund; nothing automatic calls this.
 *  Claiming the row first means two clicks cannot pay twice, and Razorpay gets a fixed key as well. */
export const POST = handle(async (req) => {
  await needStaff(req, "refunds", "Only an owner or manager can send refunds.");
  const b = await body(req), id = b.id;
  if (!isId(id)) throw new HttpError(400, "That refund was not found.");
  const r = await rpc<{ amount: number; payment_id: string | null; method: string } | null>("claim_refund", { p_id: id });
  if (!r) throw new HttpError(409, "This refund is already being sent or is done.");
  const settle = (ok: boolean, ref: string | null, why: string | null = null) => rpc("settle_refund", { p_id: id, p_ok: ok, p_ref: ref, p_error: why });
  if (r.method === "cod" || !r.payment_id) {
    const reference = str(b.reference, 80);
    if (reference.length < 4) { await settle(false, null, "Waiting for a transfer reference"); throw new HttpError(400, "Send the money by UPI or bank transfer, then enter its reference."); }
    await settle(true, reference);
  } else {
    if (!canPayOnline()) { await settle(false, null, "Razorpay is not connected"); throw new HttpError(503, "Razorpay is not connected, so the refund was not sent."); }
    let sent;
    try { sent = await refund(r.payment_id, r.amount, id); if (sent.status === "failed") throw new Error("Razorpay could not make this refund"); }
    catch (e) { const why = e instanceof Error ? e.message : "Refund failed"; await settle(false, null, why); throw new HttpError(502, `The refund was not sent: ${why}`); }
    // One that is still pending stays in progress until Razorpay's webhook settles it.
    if (sent.status === "processed") await settle(true, sent.id); else await admin(`refunds?id=eq.${id}`, { method: "PATCH", body: { provider_ref: sent.id } });
  }
  tellPeople();
  return json({ ok: true });
});
