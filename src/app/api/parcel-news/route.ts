import { tellPeople } from "@/lib/messages";
import { later } from "@/lib/problems";
import { json, rpc, sameSecret } from "@/lib/server";

/** Shiprocket reports here when a parcel moves. It refuses addresses that contain its own name, so this one does not.
 *  It expects a plain 200 for every parcel, also for one we do not know. */
export async function POST(req: Request) {
  if (!process.env.SHIPROCKET_WEBHOOK_TOKEN) return json({ error: "Not set up." }, 503);
  if (!sameSecret(req.headers.get("x-api-key"), process.env.SHIPROCKET_WEBHOOK_TOKEN)) return json({ error: "Not allowed." }, 401);
  const text = await req.text();
  let b: { awb?: unknown; current_status?: unknown };
  try { b = JSON.parse(text); } catch { return json({ error: "The request could not be read." }, 400); }
  const awb = String(b?.awb ?? "").slice(0, 60), status = typeof b?.current_status === "string" ? b.current_status : "";
  try { if (awb && status && await rpc("courier_news", { p_awb: awb, p_status: status })) tellPeople(); } catch (e) { later("/api/parcel-news", e); return json({ error: "Not processed." }, 500); }
  return json({ received: true });
}
