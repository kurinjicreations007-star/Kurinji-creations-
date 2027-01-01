import { tellPeople } from "@/lib/messages";
import { refreshPieces } from "@/lib/refresh";
import { supabaseKey, supabaseUrl } from "@/lib/supabase";

/** Called after an admin saves, so the shop shows the change straight away. */
export async function POST(req: Request) {
  const authorization = req.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return Response.json({ ok: false }, { status: 401 });
  // Signed-in people can read only their own row here, so any row means this person is an admin.
  const res = await fetch(`${supabaseUrl}/rest/v1/store_admins?select=user_id&limit=1`, { headers: { apikey: supabaseKey, authorization }, cache: "no-store" });
  const rows: unknown = res.ok ? await res.json() : [];
  if (!Array.isArray(rows) || !rows.length) return Response.json({ ok: false }, { status: 403 });
  refreshPieces(); tellPeople(); // stock may be back, and orders may have moved on
  return Response.json({ ok: true });
}
