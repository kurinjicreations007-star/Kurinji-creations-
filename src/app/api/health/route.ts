import { admin, asPerson, canTakeOrders, json } from "@/lib/server";
import { supabaseKey, supabaseUrl } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const works = (job: Promise<unknown>) => job.then(() => true, (e) => { console.error(e); return false; });
/** For a service that watches the shop: 200 when it can be read, otherwise 503. The owner also learns whether the secret key is right. */
export async function GET(req: Request) {
  const shop = await works(fetch(`${supabaseUrl}/rest/v1/store_settings?select=key&limit=1`, { headers: { apikey: supabaseKey }, cache: "no-store", signal: AbortSignal.timeout(6_000) }).then((r) => { if (!r.ok) throw new Error(`The shop answered ${r.status}`); }));
  const owner = !!req.headers.get("authorization")?.startsWith("Bearer ") && (await asPerson<boolean>(req, "has_perm", { p: "team" }).catch(() => false)) === true;
  // Only the secret key can read this table, so a public key put there by mistake is found too.
  const secret = !owner ? undefined : !canTakeOrders() ? "missing" : (await works(admin("rate_limits?select=key&limit=1"))) ? "works" : "wrong";
  return json({ ok: shop, ...(secret && { secret }) }, shop ? 200 : 503);
}
