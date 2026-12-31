// TESTS ONLY. A small stand-in for the parts of Supabase the site uses, holding everything in memory.
import http from "node:http";
import { readFileSync } from "node:fs";

let rows = JSON.parse(readFileSync(new URL("./pieces.json", import.meta.url), "utf8"));
const files = new Map(), b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const users = { "owner@demo.test": "owner", "shopper@demo.test": "shopper" };
const token = (sub, email) => `${b64({ alg: "none" })}.${b64({ sub, email, role: "authenticated", exp: 4102444800 })}.x`;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

http.createServer(async (req, res) => {
  const send = (status, data) => { res.writeHead(status, { ...cors, "content-type": "application/json" }); res.end(data === undefined ? "" : JSON.stringify(data)); };
  if (req.method === "OPTIONS") return send(200);
  const url = new URL(req.url, "http://x"), chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks), body = () => (raw.length ? JSON.parse(raw) : {});
  let sub; try { sub = JSON.parse(Buffer.from(req.headers.authorization.split(".")[1], "base64url")).sub; } catch { /* not signed in */ }
  const admin = sub === "owner", one = req.headers.accept?.includes("pgrst.object");
  if (url.pathname === "/auth/v1/token") {
    const { email, password } = body(), id = users[email];
    if (!id || password !== "demo-password-1") return send(400, { code: "invalid_credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" });
    return send(200, { access_token: token(id, email), token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "r", user: { id, email, aud: "authenticated" } });
  }
  if (url.pathname.startsWith("/auth/v1")) return send(200, {});
  if (url.pathname === "/rest/v1/store_admins") return send(200, admin ? [{ user_id: sub }] : []);
  if (url.pathname === "/rest/v1/shop_pieces") {
    const slug = url.searchParams.get("slug")?.replace("eq.", ""), hit = (r) => r.slug === slug;
    if (req.method === "GET") return send(200, rows.filter((r) => admin || !r.hidden).filter((r) => !url.searchParams.has("hidden") || !r.hidden).sort((a, b) => a.position - b.position));
    if (req.method === "POST") {
      if (!admin) return send(403, { code: "42501", message: "new row violates row-level security policy" });
      const r = body(); if (rows.some((x) => x.slug === r.slug)) return send(409, { code: "23505", message: "duplicate key" });
      rows.push(r); return send(201, one ? r : [r]);
    }
    if (!admin) return send(200, []);
    if (req.method === "PATCH") { rows = rows.map((r) => (hit(r) ? { ...r, ...body() } : r)); return send(200, rows.filter(hit)); }
    if (req.method === "DELETE") { const gone = rows.filter(hit); rows = rows.filter((r) => !hit(r)); return send(200, gone); }
  }
  const photos = /^\/storage\/v1\/object\/(public\/)?shop-pieces\/?(.*)$/.exec(url.pathname);
  if (photos) {
    if (req.method === "GET") { const f = files.get(photos[2]); if (!f) return send(404, {}); res.writeHead(200, { ...cors, "content-type": "image/jpeg" }); return res.end(f); }
    if (!admin) return send(403, { message: "new row violates row-level security policy" });
    if (req.method === "DELETE") { for (const p of body().prefixes) files.delete(p); return send(200, []); }
    const form = await new Response(raw, { headers: { "content-type": req.headers["content-type"] } }).formData();
    for (const [, v] of form) if (typeof v !== "string") files.set(photos[2], Buffer.from(await v.arrayBuffer()));
    return send(200, { Key: photos[2], Id: "1" });
  }
  send(404, { message: "not found" });
}).listen(54399, "127.0.0.1");
