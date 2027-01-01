import { sendWaiting } from "@/lib/messages";
import { refreshPieces } from "@/lib/refresh";
import { handle, HttpError, json, rpc, sameSecret } from "@/lib/server";

export const maxDuration = 60;
/** Vercel calls this once a day, with the secret. It lets go of unpaid orders, sends what is still waiting and deletes what is no longer needed. */
export const GET = handle(async (req) => {
  if (!sameSecret(req.headers.get("authorization"), process.env.CRON_SECRET && `Bearer ${process.env.CRON_SECRET}`)) throw new HttpError(401, "Not allowed.");
  const released = await rpc<number>("expire_unpaid_orders", {});
  if (released) refreshPieces();
  const sent = await sendWaiting(20);
  await rpc("tidy_up", {});
  return json({ released, sent });
});
