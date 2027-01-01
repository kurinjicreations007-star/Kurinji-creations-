import { canEmail } from "@/lib/messages";
import { body, handle, HttpError, isId, json, limit, rpc, str } from "@/lib/server";

/** "Tell me when it is back." One email, then the address is forgotten. */
export const POST = handle(async (req) => {
  const b = await body(req), email = str(b.email, 200);
  if (!canEmail()) throw new HttpError(503, "We cannot send emails yet. Please ask us on WhatsApp.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Check the email address.");
  if (!isId(b.product) || (b.variant != null && !isId(b.variant))) throw new HttpError(400, "That piece was not found.");
  await limit(req, "notify", 10, 3600);
  await rpc("ask_for_stock", { p_product: b.product, p_variant: b.variant ?? null, p_email: email });
  return json({ ok: true });
});
