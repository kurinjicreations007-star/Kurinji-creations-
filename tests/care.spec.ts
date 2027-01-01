import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

test.describe.configure({ mode: "default" }); // in order, and carrying on after a failure
const db = process.env.NEXT_PUBLIC_SHOP_DB_URL!, key = process.env.NEXT_PUBLIC_SHOP_DB_KEY!, service = process.env.SUPABASE_SERVICE_ROLE_KEY!, pass = "demo-password-1", plain = "http://localhost:3002";
const root = { apikey: service, authorization: `Bearer ${service}` };
const get = async (r: APIRequestContext, path: string) => (await r.get(`${db}/rest/v1/${path}`, { headers: root })).json();
const tokenOf = async (r: APIRequestContext, who: string) => (await (await r.post(`${db}/auth/v1/token?grant_type=password`, { headers: { apikey: key }, data: { email: `${who}@demo.test`, password: pass } })).json()).access_token as string;
const psql = (name: string, args: string[], input?: string) => execFileSync("psql", ["-h", "/tmp", "-p", "54322", "-U", "postgres", "-d", name, "-v", "ON_ERROR_STOP=1", "-qAt", ...args], { input, encoding: "utf8", maxBuffer: 1e9, stdio: ["pipe", "pipe", "pipe"] }).trim();
const sql = (q: string, name = "kurinji") => psql(name, ["-c", q]);
const problems = (r: APIRequestContext, side: string) => get(r, `site_problems?side=eq.${side}&select=place,message,times,sorted_at&order=first_at`) as Promise<{ place: string; message: string; times: number; sorted_at: string | null }[]>;
const enter = async (page: Page, tab: string, who = "owner") => { await page.goto("/admin"); await page.getByLabel("Email").fill(`${who}@demo.test`); await page.getByLabel("Password").fill(pass); await page.getByRole("button", { name: "Sign in" }).click(); await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: tab, exact: true }).click(); };
const sound = async (page: Page) => {
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  for (const width of [320, 390, 768, 1024, 1440]) { await page.setViewportSize({ width, height: 850 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0); } await page.setViewportSize({ width: 390, height: 844 });
};
const blocked = (page: Page) => page.addInitScript(() => { const w = window as unknown as { no: string[] }; w.no = []; document.addEventListener("securitypolicyviolation", (e) => w.no.push(`${e.violatedDirective} ${e.blockedURI}`)); });
const no = (page: Page) => page.evaluate(() => (window as unknown as { no: string[] }).no);

test("the security rules block nothing the shop needs", async ({ page }) => {
  await blocked(page); const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  for (const path of ["/", "/piece/test-chain", "/bag", "/checkout", "/account", "/saved", "/help", "/made-to-order", "/contact", "/privacy"]) { await page.goto(path); await page.waitForLoadState("networkidle"); expect(await no(page), path).toEqual([]); }
  await enter(page, "Overview"); for (const tab of await page.getByRole("navigation", { name: "Manage" }).getByRole("button").allTextContents()) { await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: tab, exact: true }).click(); await page.waitForLoadState("networkidle"); expect(await no(page), tab).toEqual([]); }
  expect(errors).toEqual([]);
});

test("a script slipped into the admin does not run, and no page can be framed", async ({ page, request }) => {
  // Both as if they had got into the page that the server sends.
  const slip = async (path: string) => { await page.route(`**${path}`, async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace("</main>", '<script>window.bad=["script"]</script><img src="/none.png" onerror="(window.bad??=[]).push(1)"></main>') }); }); await page.goto(path); await page.waitForLoadState("networkidle"); return page.evaluate(() => (window as unknown as { bad?: unknown[] }).bad ?? []); };
  expect(await slip("/admin")).toEqual([]); await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible(); expect(await slip("/help")).not.toEqual([]); // the trick itself works where the looser rules apply
  const codes = await Promise.all([1, 2].map(async () => /nonce-([^']+)/.exec((await request.get("/admin")).headers()["content-security-policy"])?.[1])); expect(codes[0]).toBeTruthy(); expect(codes[0]).not.toBe(codes[1]);
  for (const path of ["/", "/admin", "/api/health"]) { const h = (await request.get(path)).headers(); expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'"); expect(h["x-frame-options"]).toBe("DENY"); expect(h["x-content-type-options"]).toBe("nosniff"); }
});

test("what breaks in a browser is listed without anything about the visitor", async ({ page, request }) => {
  await page.route("**/broken.js", (r) => r.fulfill({ contentType: "text/javascript", body: 'setTimeout(() => { throw new Error("Broken for meena@mail.test on 98765 01234 at /order?token=abc"); });' })); await page.goto("/shop?q=secret"); await page.waitForLoadState("networkidle"); await page.addScriptTag({ url: "/broken.js" });
  await expect.poll(() => problems(request, "browser")).toContainEqual(expect.objectContaining({ place: "/shop", message: "Error: Broken for (email) on (number) at /order", times: 1 }));
  await page.evaluate(() => { void fetch("https://unknown.example/path?who=meena").catch(() => undefined); }); await expect.poll(() => problems(request, "browser")).toContainEqual(expect.objectContaining({ place: "/shop", message: "Blocked https://unknown.example (connect-src)" }));
  const before = (await problems(request, "browser")).length, send = (data: unknown, headers = {}) => request.post("/api/trouble", { data: data as object, headers });
  for (const [data, headers] of [[{ place: "/", message: "from elsewhere" }, { "sec-fetch-site": "cross-site" }], [{ place: "nowhere", message: "x" }, {}], [{ "csp-report": { "blocked-uri": "inline", "document-uri": "http://localhost:3000/" } }, {}], [[1], {}]] as const) expect((await send(data, headers)).status()).toBe(204);
  expect(await problems(request, "browser")).toHaveLength(before);
  for (let i = 0; i < 30; i++) await send({ place: "/", message: `flood ${i}` }, { "x-forwarded-for": "10.9.9.9" }); expect((await problems(request, "browser")).length - before).toBe(20);
});

test("a failure on the server shows a kind page, is listed once and sends the owner one email", async ({ page, request }) => {
  const mails = async () => ((await (await request.get(`${db}/inbox`)).json()) as { to: string; body: { subject?: string } }[]).filter((m) => m.body.subject === "Something went wrong on the shop"), g = "function public.expire_unpaid_orders()";
  const sig = sql("select p.oid::regprocedure from pg_proc p where p.proname = 'price_cart'");
  sql(`revoke execute on function ${sig} from service_role`);
  try { for (let i = 0; i < 2; i++) { const r = await request.post("/api/quote", { data: { items: [], pincode: "600017" } }); expect(r.status()).toBe(500); expect((await r.json()).error).toBe("Something went wrong on our side. Please try again."); await expect.poll(async () => (await problems(request, "server")).find((p) => p.place === "/api/quote")?.times).toBe(i + 1); } } finally { sql(`grant execute on function ${sig} to service_role`); }
  await expect.poll(async () => (await mails()).map((m) => m.to)).toEqual(["shop@owner.test"]);
  sql(`revoke execute on ${g} from service_role`);
  try { await page.goto(`/order/${crypto.randomUUID()}?token=${crypto.randomUUID()}`); await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page did not load"); await sound(page); } finally { sql(`grant execute on ${g} to service_role`); }
  await expect.poll(async () => (await problems(request, "server")).some((p) => p.place === "/order/(id)")).toBe(true); expect(await mails()).toHaveLength(1);
});

test("the owner sees what is wrong and sorts it", async ({ page, request }) => {
  await request.get("/api/cron", { headers: { authorization: "Bearer local_cron" } });
  await enter(page, "Shop health"); const row = (name: string) => page.locator(".checks li").filter({ has: page.getByText(name, { exact: true }) });
  await expect(row("Shop")).toContainText("Good"); await expect(row("Secret key")).toContainText("Good"); await expect(row("Daily clean-up")).toContainText(/Last ran .*Good/); await expect(row("Backup")).toContainText("None downloaded yet."); await sound(page);
  const line = page.getByRole("listitem").filter({ hasText: "/api/quote" }); await expect(line).toContainText("2 times"); await line.getByRole("button", { name: /^Sorted/ }).click(); await expect(page.locator(".adm-msg")).toHaveText("Removed. It comes back if it happens again."); await expect(line).toHaveCount(0);
});

test("a downloaded backup fills a new database with the same shop", async ({ page, request }, info) => {
  await enter(page, "Shop health"); const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download a backup" }).click()]); expect(file.suggestedFilename()).toMatch(/^kurinji-backup-\d{4}-\d\d-\d\d\.json$/);
  const path = info.outputPath("backup.json"); await file.saveAs(path); const text = readFileSync(path, "utf8"), b = JSON.parse(text); expect(text).not.toContain("encrypted_password"); expect(b.tables.store_orders.length).toBeGreaterThan(0); await expect(page.locator(".adm-msg")).toContainText("Keep the file somewhere private"); await expect(page.locator(".checks li").filter({ hasText: "Last downloaded" })).toContainText("Good");
  const restore = info.outputPath("restore.sql"); writeFileSync(restore, execFileSync("node", ["scripts/restore-backup.mjs", path], { encoding: "utf8", maxBuffer: 1e9 }));
  sql("drop database if exists restored with (force)", "postgres"); sql("create database restored", "postgres");
  psql("restored", [], execFileSync(`${process.env.PGBIN ?? "/usr/lib/postgresql/16/bin"}/pg_dump`, ["-h", "/tmp", "-p", "54322", "-U", "postgres", "--schema-only", "kurinji"], { encoding: "utf8", maxBuffer: 1e9 }).replace("CREATE SCHEMA public;", ""));
  psql("restored", ["-f", restore]);
  const names = Object.keys(b.tables); expect(names.length).toBeGreaterThan(28); const sum = (d: string) => names.map((t) => `${t} ${sql(`select count(*), md5(string_agg(x::text, '|' order by x::text collate "C")) from public."${t}" x`, d)}`), skip = (l: string[]) => l.filter((x) => !x.startsWith("outgoing_messages"));
  expect(skip(sum("restored"))).toEqual(skip(sum("kurinji")));
  const q = "select string_agg(sequencename || last_value, ',' order by sequencename) from pg_sequences where schemaname = 'public'"; expect(sql(q, "restored")).toBe(sql(q)); expect(sql("select count(*) from auth.users u join public.store_admins a on a.user_id = u.id where a.role = 'owner'", "restored")).toBe(sql("select count(*) from public.store_admins where role = 'owner'"));
  // The rules still hold afterwards, and a shop in use is never overwritten.
  expect(sql("select count(*) from pg_trigger where not tgisinternal and tgenabled = 'O'", "restored")).toBe(sql("select count(*) from pg_trigger where not tgisinternal and tgenabled = 'O'")); expect(() => psql("restored", ["-f", restore])).toThrow(/already in use/); sql("drop database restored with (force)", "postgres");
  expect(await get(request, "site_marks?key=eq.backup")).toHaveLength(1);
});

test("only the owner can read the report or take a backup", async ({ request }) => {
  for (const who of ["manager", "support", "warehouse", "shopper", ""]) {
    const t = who ? await tokenOf(request, who) : key; expect(t, who).toBeTruthy(); const headers = { apikey: key, authorization: `Bearer ${t}` };
    for (const [name, data] of [["shop_backup", {}], ["shop_health", {}], ["sort_problem", { p_id: crypto.randomUUID() }], ["note_problem", { p_side: "server", p_place: "/", p_message: "x" }]] as const) expect((await request.post(`${db}/rest/v1/rpc/${name}`, { headers, data })).ok(), `${who} ${name}`).toBe(false);
    for (const table of ["site_problems", "site_marks"]) { const r = await request.get(`${db}/rest/v1/${table}`, { headers }); expect(r.ok() ? await r.json() : []).toEqual([]); }
    expect(await (await request.get("/api/health", { headers })).json()).toEqual({ ok: true });
  }
});

test("the health check tells the owner when the secret key is missing or wrong", async ({ request }) => {
  const headers = { authorization: `Bearer ${await tokenOf(request, "owner")}` }; expect(await (await request.get("/api/health", { headers })).json()).toEqual({ ok: true, secret: "works" }); expect(await (await request.get(`${plain}/api/health`, { headers })).json()).toEqual({ ok: true, secret: "missing" });
  const site = spawn("node_modules/.bin/next", ["start", "-p", "3003"], { env: { ...process.env, SUPABASE_SERVICE_ROLE_KEY: key }, stdio: "ignore" });
  try { await expect.poll(() => request.get("http://localhost:3003/api/health", { headers }).then((r) => r.json(), () => null), { timeout: 15_000 }).toEqual({ ok: true, secret: "wrong" }); } finally { site.kill(); }
});
