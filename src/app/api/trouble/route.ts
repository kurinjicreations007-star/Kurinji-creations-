import { body, limit } from "@/lib/server";
import { problem } from "@/lib/problems";

/** A page tells us that something broke, or that the browser blocked an address which is not on our list (next.config.ts).
 *  The answer is always the same, and a problem with this itself is only logged. */
export async function POST(req: Request) {
  const done = new Response(null, { status: 204 }), from = req.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return done;
  try {
    const b = await body(req), csp = b["csp-report"] as Record<string, unknown> | undefined;
    let place = String(b.place ?? ""), message = String(b.message ?? "");
    if (csp) {
      // Add-ons in the visitor's browser are blocked all the time. Only a real web address is worth knowing.
      const blocked = String(csp["blocked-uri"] ?? ""); if (!blocked.startsWith("https://")) return done;
      place = new URL(String(csp["document-uri"])).pathname; message = `Blocked ${new URL(blocked).origin} (${csp["effective-directive"] ?? csp["violated-directive"]})`;
    }
    if (!place.startsWith("/") || !message) return done;
    await limit(req, "trouble", 20, 600);
    await problem("browser", place, message);
  } catch (e) { console.error(e); }
  return done;
}
