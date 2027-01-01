import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

test.describe.configure({ mode: "default" }); // in order, and carrying on after a failure
const db = process.env.NEXT_PUBLIC_SHOP_DB_URL!, key = process.env.NEXT_PUBLIC_SHOP_DB_KEY!, service = process.env.SUPABASE_SERVICE_ROLE_KEY!, pass = "demo-password-1", plain = "http://localhost:3002";
const root = { apikey: service, authorization: `Bearer ${service}` };
const get = async (r: APIRequestContext, path: string) => (await r.get(`${db}/rest/v1/${path}`, { headers: root })).json();
const change = async (r: APIRequestContext, path: string, data: object) => { const a = await r.patch(`${db}/rest/v1/${path}`, { headers: root, data }); expect(a.ok(), await a.text()).toBe(true); };
const tokenOf = async (r: APIRequestContext, who: string) => (await (await r.post(`${db}/auth/v1/token?grant_type=password`, { headers: { apikey: key }, data: { email: `${who}@demo.test`, password: pass } })).json()).access_token as string;
const rpc = (r: APIRequestContext, token: string, name: string, data: object) => r.post(`${db}/rest/v1/rpc/${name}`, { headers: { apikey: key, authorization: `Bearer ${token}` }, data });
type Sent = { via: string; to: string; body: { subject?: string; text?: string; html?: string; reply_to?: string; template?: { name: string; components: { parameters: { text: string }[] }[] } } };
const inbox = async (r: APIRequestContext, to: string) => ((await (await r.get(`${db}/inbox`)).json()) as Sent[]).filter((m) => m.to === to);
const subjects = (r: APIRequestContext, to: string) => async () => (await inbox(r, to)).map((m) => m.body.subject ?? m.body.template?.name);
const cron = async (r: APIRequestContext) => { const a = await r.get("/api/cron", { headers: { authorization: "Bearer local_cron" } }); expect(a.ok(), await a.text()).toBe(true); return a.json(); };
const staff = async (r: APIRequestContext, path: string, who: string, data: object = {}) => r.post(path, { headers: { authorization: `Bearer ${await tokenOf(r, who)}` }, data });
const enter = async (page: Page, tab: string) => { await page.goto("/admin"); await page.getByLabel("Email").fill("owner@demo.test"); await page.getByLabel("Password").fill(pass); await page.getByRole("button", { name: "Sign in" }).click(); await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: tab, exact: true }).click(); };
const sound = async (page: Page) => {
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  for (const width of [320, 390, 768, 1024, 1440]) { await page.setViewportSize({ width, height: 850 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0); } await page.setViewportSize({ width: 390, height: 844 });
};
/** Products of its own, so that what the other tests changed does not matter. */
test.beforeAll(async ({ request }) => {
  const [like] = await get(request, "products?slug=eq.test-chain&select=category_id"), add = async (table: string, data: object) => { const a = await request.post(`${db}/rest/v1/${table}`, { headers: { ...root, prefer: "return=representation" }, data }); expect(a.ok(), await a.text()).toBe(true); return (await a.json())[0]; };
  if ((await get(request, "products?slug=eq.news-band&select=id")).length) return;
  for (const [slug, name, stock] of [["news-band", "News band", 4], ["news-clock", "News clock", 0]] as const) {
    const p = await add("products", { slug, name, category_id: like.category_id, price_paise: 150000, is_active: true, position: 90, stock_quantity: stock, rating_avg: 4, rating_count: 1 }); await add("product_images", { product_id: p.id, image_url: "/pieces/blue-line-band-1.webp", alt_text: name, sort_order: 0, is_primary: true });
    if (slug === "news-band") for (const v of [{ colour: "Red", size: "S", stock_quantity: 4, price_paise: 170000 }, { colour: "Green", size: "S", stock_quantity: 0, price_paise: null }]) await add("product_variants", { product_id: p.id, ...v });
  }
  await staff(request, "/api/refresh", "owner"); await expect.poll(async () => (await request.get("/piece/news-band")).status(), { timeout: 15_000 }).toBe(200);
});
let ip = 1;
const buy = async (r: APIRequestContext, email: string, more: { pin?: string; method?: string; whatsapp?: boolean; phone?: string } = {}) => {
  const items = [{ product_id: (await get(r, "products?slug=eq.test-chain&select=id"))[0].id, quantity: 1 }], pin = more.pin ?? "600017", payment_method = more.method ?? "cod";
  const q = await (await r.post("/api/quote", { data: { items, pincode: pin, payment_method } })).json(), res = await r.post("/api/order", { headers: { "x-forwarded-for": `10.3.0.${ip++}` }, data: { address: { name: "Meena Kumar", phone: more.phone ?? "9876501234", email, address: "7 Test Road, Adyar", city: "Chennai", state: "Tamil Nadu", pin }, whatsapp: more.whatsapp ?? false, payment_method, key: crypto.randomUUID(), items, expected: q.total_paise } });
  expect(res.ok(), await res.text()).toBe(true); const o = await res.json(); return { ...o, items: (await get(r, `store_order_items?order_id=eq.${o.id}&select=id`)).map((i: { id: string }) => i.id) } as { id: string; token: string; number: number; items: string[] };
};
const pack = async (r: APIRequestContext, items: string[]) => { const t = await tokenOf(r, "owner"); for (const i of items) expect((await rpc(r, t, "advance_order_item", { p_item: i, p_status: "packed" })).ok()).toBe(true); return t; };

test("the owner fills in the shop's details, and the policy pages show them", async ({ page }) => {
  await enter(page, "Shop details"); await expect(page.getByText(/Still missing: .*a grievance officer/)).toBeVisible(); await sound(page);
  await page.getByLabel("Email", { exact: true }).fill("nonsense"); await page.getByRole("button", { name: "Save details" }).click(); await expect(page.locator(".adm-msg")).toHaveText("Check the email address.");
  await page.getByLabel("Email", { exact: true }).fill("shop@owner.test"); await page.getByLabel("Phone", { exact: true }).fill("+91 98765 00000"); await page.getByLabel("Officer’s name").fill("Devi Test"); await page.getByLabel("Their role").fill("Owner");
  await page.getByLabel("Who pays for sending a piece back?").selectOption("shop"); await page.getByLabel("Refund within, in days").fill("7"); await page.getByRole("button", { name: "Save details" }).click(); await expect(page.locator(".adm-msg")).toHaveText("Saved. The policy pages show it now.");
  await expect(page.getByText(/Still missing: .*(grievance|email)/)).toHaveCount(0); await expect(page.getByRole("link", { name: "http://localhost:3000/feed.xml" })).toBeVisible(); for (const s of ["Email", "WhatsApp messages", "Shiprocket", "Daily clean-up"]) await expect(page.getByRole("listitem").filter({ hasText: s })).toContainText(/On$/);
  await page.goto("/contact"); await expect(page.getByText("Devi Test, Owner")).toBeVisible(); await expect(page.getByText("within 48 hours")).toBeVisible(); await sound(page);
  await page.goto("/returns"); await expect(page.getByText("We pay for sending it back.")).toBeVisible(); await expect(page.getByText(/We send it within 7 days/)).toBeVisible(); await sound(page);
  await page.goto("/privacy"); await expect(page.getByRole("link", { name: "shop@owner.test" })).toBeVisible(); await expect(page.getByText("Google Analytics")).toHaveCount(0);
});

test("an order on the site is confirmed by email, and on WhatsApp only when the box is ticked", async ({ page, request }) => {
  await page.goto("/piece/test-chain"); await expect(page.getByRole("link", { name: "Return it within 7 days" })).toBeVisible(); await page.getByRole("button", { name: "Add to bag", exact: true }).click(); await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click();
  await page.getByLabel("Full name").fill("Ravi <b>Test</b>"); await page.getByLabel("Mobile number").fill("9876511111"); await page.getByLabel("Email").fill("ravi@mail.test"); await page.getByLabel("House, street and area").fill("5 Test Street"); await page.getByLabel("Town or city").fill("Chennai"); await page.getByRole("textbox", { name: "PIN code" }).fill("600017");
  const box = page.getByLabel("Send me news about this order on WhatsApp"); await expect(box).not.toBeChecked(); await box.check(); await page.getByRole("radio", { name: /^Cash on delivery/ }).check(); await sound(page);
  await page.getByRole("button", { name: "Place order" }).click(); await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Order \d+$/); const link = page.url(), number = (await page.getByRole("heading", { level: 1 }).textContent())!.slice(6);
  await expect.poll(subjects(request, "ravi@mail.test")).toEqual([`We have your order ${number}`]); await expect.poll(subjects(request, "919876511111")).toEqual(["order_placed"]); await expect.poll(subjects(request, "shop@owner.test")).toContainEqual(expect.stringContaining(`New order ${number}`));
  const [mail] = await inbox(request, "ravi@mail.test"), [wa] = await inbox(request, "919876511111"); expect(mail.body.text).toContain(link); expect(mail.body.html).not.toContain("<b>"); expect(mail.body.reply_to).toBe("shop@owner.test"); expect(wa.body.template!.components[0].parameters[3].text).toBe(link);
  const quiet = await buy(request, "", { phone: "9876522222" }); await cron(request); expect(await inbox(request, "919876522222")).toEqual([]); expect(await get(request, `outgoing_messages?order_id=eq.${quiet.id}&kind=neq.shop_order`)).toEqual([]);
});

test("customers hear about sending, delivery, cancelling and refunds once each", async ({ page, request }) => {
  const o = await buy(request, "meena@mail.test"), t = await pack(request, o.items); await rpc(request, t, "create_shipment", { p_items: o.items, p_courier: "Test Courier", p_tracking: "TC777", p_url: "https://track.example/TC777" });
  const [s] = await get(request, `shipments?order_id=eq.${o.id}`); await rpc(request, t, "update_shipment", { p_id: s.id, p_status: "delivered", p_note: "Meena" }); expect((await staff(request, "/api/messages", "warehouse")).ok()).toBe(true); await staff(request, "/api/messages", "owner");
  await expect.poll(async () => (await subjects(request, "meena@mail.test")()).sort()).toEqual([`We have your order ${o.number}`, `Your order ${o.number} is on its way`, `Your order ${o.number} was delivered`].sort());
  expect((await inbox(request, "meena@mail.test")).find((m) => m.body.subject!.includes("on its way"))!.body.text).toContain("https://track.example/TC777");
  await enter(page, "Orders"); await page.getByLabel("Find an order").fill(String(o.number)); await page.getByRole("button", { name: "Find", exact: true }).click(); await expect(page.getByLabel(`Order ${o.number}`, { exact: true })).toContainText(/Customer told: .*delivered \(email\)/);
  const c = await buy(request, "anu@mail.test"); for (const i of c.items) await rpc(request, t, "cancel_order_item", { p_item: i, p_reason: "Test" }); await staff(request, "/api/messages", "owner");
  await expect.poll(subjects(request, "anu@mail.test")).toContain(`Your order ${c.number} is cancelled`); expect((await inbox(request, "anu@mail.test")).at(-1)!.body.text).toContain("You were not charged.");
  expect((await staff(request, "/api/messages", "shopper")).status()).toBe(403); expect((await request.post("/api/messages")).status()).toBe(403);
});

test("a bad address is given up, and a slow service is tried again", async ({ request }) => {
  const bad = await buy(request, "broken@mail.test"), slow = await buy(request, "slow@mail.test"), state = async (id: string) => (await get(request, `outgoing_messages?order_id=eq.${id}&kind=eq.placed`))[0];
  await expect.poll(async () => (await state(bad.id)).status).toBe("failed"); expect((await state(bad.id)).error).toContain("Invalid"); await expect.poll(async () => (await state(slow.id)).error).toBe("Try again later"); expect((await state(slow.id)).status).toBe("waiting"); await cron(request); expect((await state(slow.id)).status).toBe("waiting");
  await change(request, `outgoing_messages?order_id=eq.${slow.id}`, { next_at: "2020-01-01" }); await cron(request); expect((await state(slow.id)).status).toBe("sent"); await cron(request); expect((await inbox(request, "slow@mail.test")).length).toBe(1);
  // News from before a service was connected stays unsent.
  const old = await buy(request, ""); await request.post(`${db}/rest/v1/outgoing_messages`, { headers: root, data: { order_id: old.id, kind: "placed", ref: "old", channel: "email", recipient: "old@mail.test", created_at: new Date(Date.now() - 3 * 864e5).toISOString() } }); await cron(request); expect(await inbox(request, "old@mail.test")).toEqual([]);
});

test("one reminder for a payment that was not finished, and none for someone who ordered again", async ({ request }) => {
  const a = await buy(request, "kavi@mail.test", { method: "razorpay", phone: "9876533331" }), b = await buy(request, "again@mail.test", { method: "razorpay", phone: "9876533332" }); await buy(request, "", { phone: "9876533332" });
  for (const o of [a, b]) await change(request, `store_orders?id=eq.${o.id}`, { hold_expires_at: "2020-01-01" });
  await cron(request); await cron(request); await expect.poll(subjects(request, "kavi@mail.test")).toEqual([`Your order ${a.number} was not paid`]); expect(await inbox(request, "again@mail.test")).toEqual([]);
  expect((await request.get("/api/cron")).status()).toBe(401); expect((await request.get("/api/cron", { headers: { authorization: "Bearer undefined" } })).status()).toBe(401);
});

test("someone asks to hear when a piece is back, and gets one email", async ({ page, request }) => {
  await page.goto("/piece/news-clock"); await page.getByRole("button", { name: "Tell me when it is back" }).click(); await expect(page.getByText("Enter your email address.")).toBeVisible(); await sound(page);
  await page.getByLabel("Your email").fill("Wait@Mail.test"); await page.getByRole("button", { name: "Tell me when it is back" }).click(); await expect(page.getByText("We will send you one email when it is back.")).toBeVisible();
  await page.goto("/piece/news-band"); await page.getByText("Is your choice sold out?").click(); await page.getByLabel("Which one?").selectOption({ label: "Green, S" }); await page.getByLabel("Your email").fill("green@mail.test"); await sound(page); await page.getByRole("button", { name: "Tell me when it is back" }).click(); await expect(page.getByText("We will send you one email when it is back.")).toBeVisible();
  await cron(request); expect(await inbox(request, "wait@mail.test")).toEqual([]);
  const [watch] = await get(request, "products?slug=eq.news-clock&select=id"), [green] = await get(request, `product_variants?colour=eq.Green&product_id=eq.${(await get(request, "products?slug=eq.news-band&select=id"))[0].id}&select=id,product_id`), t = await tokenOf(request, "owner");
  await rpc(request, t, "adjust_stock", { p_product: watch.id, p_variant: null, p_delta: 2, p_reason: "Test" }); await rpc(request, t, "adjust_stock", { p_product: green.product_id, p_variant: green.id, p_delta: 1, p_reason: "Test" }); await staff(request, "/api/refresh", "owner"); await cron(request);
  await expect.poll(subjects(request, "wait@mail.test")).toEqual(["News clock is back in stock"]); await expect.poll(async () => (await inbox(request, "green@mail.test"))[0]?.body.text).toContain(`?choice=${green.id}`); expect(await get(request, "stock_alerts")).toEqual([]);
  await expect.poll(async () => { await page.goto(`/piece/news-band?choice=${green.id}`); return page.getByRole("radio", { name: "Green" }).isChecked(); }).toBe(true); await expect(page.getByRole("radio", { name: "S", exact: true })).toBeChecked();
  for (const [data, status] of [[{ product: watch.id, email: "x" }, 400], [{ product: "1", email: "a@b.cd" }, 400], [{ product: crypto.randomUUID(), email: "a@b.cd" }, 409]] as const) expect((await request.post("/api/notify-me", { data })).status()).toBe(status);
  await rpc(request, t, "adjust_stock", { p_product: watch.id, p_variant: null, p_delta: -2, p_reason: "Test" }); await rpc(request, t, "adjust_stock", { p_product: green.product_id, p_variant: green.id, p_delta: -1, p_reason: "Test" }); await staff(request, "/api/refresh", "owner");
});

test("a packed order is booked with Shiprocket, and the courier's news moves it on", async ({ page, request }) => {
  const o = await buy(request, "ship@mail.test"); await pack(request, o.items); await enter(page, "Orders"); const card = page.getByLabel(`Order ${o.number}`, { exact: true });
  await card.getByLabel("Weight with packing, in grams").fill("150"); await sound(page); await card.getByRole("button", { name: "Book with Shiprocket" }).click(); await expect(page.locator(".adm-msg")).toHaveText(new RegExp(`^Order ${o.number} is booked with Blue Dart, tracking number SRTEST`));
  const [s] = await get(request, `shipments?order_id=eq.${o.id}`), mine = ((await (await request.get(`${db}/shiprocket/parcels`)).json()) as Record<string, unknown>[]).filter((p) => p.order_id === String(o.number)), [row] = await get(request, `store_orders?id=eq.${o.id}`);
  expect(mine.length).toBe(1); expect(mine[0]).toMatchObject({ payment_method: "COD", sub_total: row.total_paise / 100, weight: 0.15, billing_customer_name: "Meena", billing_last_name: "Kumar", billing_pincode: "600017", pickup_location: "Home", awb: s.tracking_number });
  await page.getByRole("button", { name: /^On the way/ }).click(); await expect(card.getByRole("link", { name: "Parcel label" })).toHaveAttribute("href", /^https:\/\/labels\.example/);
  const news = (current_status: string, token = "local_courier", awb = s.tracking_number) => request.post("/api/parcel-news", { headers: { "x-api-key": token }, data: { awb, current_status } });
  expect((await news("DELIVERED", "wrong")).status()).toBe(401); expect((await news("DELIVERED", "local_courier", "unknown")).status()).toBe(200);
  await news("RTO DELIVERED"); expect((await get(request, `store_orders?id=eq.${o.id}`))[0].status).toBe("shipped"); await page.reload(); await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Orders" }).click(); await page.getByRole("button", { name: /^On the way/ }).click(); await expect(card).toContainText("Courier says: rto delivered");
  await news("Delivered"); await news("Delivered"); expect((await get(request, `store_orders?id=eq.${o.id}`))[0]).toMatchObject({ status: "delivered", payment_status: "paid" }); await expect.poll(subjects(request, "ship@mail.test")).toContain(`Your order ${o.number} was delivered`);
});

test("when no courier takes a parcel, trying again does not book it twice", async ({ request }) => {
  await request.post(`${db}/rest/v1/serviceable_pincodes`, { headers: root, data: { prefix: "9", min_days: 5, max_days: 9 } });
  const o = await buy(request, "", { pin: "900001" }), data = { id: o.id, weight: 100, length: 10, breadth: 10, height: 5 }; expect((await staff(request, "/api/admin/courier", "warehouse", data)).status()).toBe(409); await pack(request, o.items);
  expect((await staff(request, "/api/admin/courier", "support", data)).status()).toBe(403); expect((await staff(request, "/api/admin/courier", "owner", { ...data, weight: 0 })).status()).toBe(400);
  const no = await staff(request, "/api/admin/courier", "warehouse", data); expect(no.status()).toBe(502); expect((await no.json()).error).toContain("No courier serves this PIN code"); expect(await get(request, `shipments?order_id=eq.${o.id}`)).toEqual([]);
  await request.post(`${db}/shiprocket/fix`); const both = await Promise.all([staff(request, "/api/admin/courier", "warehouse", data), staff(request, "/api/admin/courier", "owner", data)]); expect(both.map((r) => r.status()).sort()).toEqual([200, 409]);
  expect(((await (await request.get(`${db}/shiprocket/parcels`)).json()) as { order_id: string }[]).filter((p) => p.order_id === String(o.number)).length).toBe(1); expect((await get(request, `shipments?order_id=eq.${o.id}`)).length).toBe(1);
});

test("search engines get clean addresses, product facts and a product list without samples", async ({ page, request }) => {
  const facts = async (url: string) => { await page.goto(url); return (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t)); }, canonical = () => page.locator('link[rel="canonical"]').getAttribute("href");
  const [product, crumbs] = await facts("/piece/test-chain?choice=x"); expect(product).toMatchObject({ "@type": "Product", name: "Test chain", offers: { "@type": "Offer", price: 900, priceCurrency: "INR", hasMerchantReturnPolicy: { merchantReturnDays: 7 } } }); expect(crumbs["@type"]).toBe("BreadcrumbList"); expect(await canonical()).toBe("http://localhost:3000/piece/test-chain");
  const [cuff] = await facts("/piece/news-band"); expect(cuff).toMatchObject({ offers: { "@type": "AggregateOffer", lowPrice: 1500 }, aggregateRating: { ratingValue: 4, reviewCount: 1 } });
  expect(await facts("/piece/lotus-infinity-necklace")).toEqual([]); await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/); await page.goto("/shop?type=chains&sort=low"); expect(await canonical()).toBe("http://localhost:3000/shop?type=chains");
  const robots = await (await request.get("/robots.txt")).text(), map = await (await request.get("/sitemap.xml")).text(), feed = await (await request.get("/feed.xml")).text(), samples = (await get(request, "products?is_sample=is.true&select=slug")) as { slug: string }[];
  expect(robots).toContain("Disallow: /order/"); expect(map).toContain("/piece/test-chain<"); expect(map).toContain("/returns<"); expect(samples.length).toBeGreaterThan(5); for (const s of samples) { expect(map).not.toContain(`/piece/${s.slug}<`); expect(feed).not.toContain(`/piece/${s.slug}<`); }
  const count = await page.evaluate((x) => { const d = new DOMParser().parseFromString(x, "application/xml"); return [d.querySelectorAll("parsererror").length, d.querySelectorAll("item").length]; }, feed); expect(count[0]).toBe(0); expect(count[1]).toBeGreaterThan(5);
});

test("nothing goes to Google or Meta before a yes, and never from a private page", async ({ page, request }) => {
  const asked: string[] = []; for (const host of ["https://www.googletagmanager.com/**", "https://connect.facebook.net/**"]) await page.route(host, (r) => { asked.push(r.request().url()); return r.fulfill({ contentType: "text/javascript", body: "" }); });
  const calls = () => page.evaluate(() => [...(window.dataLayer ?? []).map((a) => [...(a as unknown as unknown[])]), ...((window.fbq as unknown as { queue: unknown[] })?.queue ?? [])] as unknown[][]), did = async (name: string) => (await calls()).some((c) => c[1] === name), ask = page.getByRole("region", { name: "Visitor statistics" });
  await page.goto("/"); await expect(ask).toHaveCount(0); await change(request, "store_settings?key=eq.tracking", { value: { ga4: "G-TEST12345", pixel: "123456789012" } }); await staff(request, "/api/refresh", "owner");
  await expect.poll(async () => { await page.goto("/"); await page.waitForLoadState("networkidle"); return ask.count(); }).toBe(1); await sound(page); await ask.getByRole("button", { name: "No, thank you" }).click(); await page.goto("/piece/test-chain"); await expect(ask).toHaveCount(0); expect(asked).toEqual([]);
  await page.getByRole("button", { name: "Visitor statistics" }).click(); await ask.getByRole("button", { name: "Yes, allow" }).click(); await expect.poll(() => asked.length).toBe(2); expect(await did("page_view")).toBe(true);
  await page.reload(); await expect.poll(() => did("ViewContent")).toBe(true); await page.getByRole("button", { name: "Add to bag", exact: true }).click(); expect(await did("add_to_cart")).toBe(true); await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click(); await expect.poll(() => did("begin_checkout")).toBe(true);
  await page.getByLabel("Full name").fill("Meena Kumar"); await page.getByLabel("Mobile number").fill("9876544444"); await page.getByLabel("House, street and area").fill("7 Test Road, Adyar"); await page.getByLabel("Town or city").fill("Chennai"); await page.getByRole("textbox", { name: "PIN code" }).fill("600017"); await page.getByRole("radio", { name: /^Cash on delivery/ }).check();
  const seen = page.waitForFunction(() => { const q = (window.dataLayer ?? []).map((a) => [...(a as unknown as unknown[])]).find((a) => a[1] === "purchase"); return q && JSON.stringify([q, (window.fbq as unknown as { queue: unknown[] }).queue]); }); await page.getByRole("button", { name: "Place order" }).click(); const said = await (await seen).jsonValue() as string; expect(said).toMatch(/"transaction_id":"\d+"/); for (const secret of ["token", "9876544444", "Meena", "Adyar"]) expect(said).not.toContain(secret);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Order \d+$/); const clean = () => page.evaluate(() => !window.gtag && !window.fbq && !document.querySelector('script[src*="googletagmanager"],script[src*="facebook"]')); expect(await clean()).toBe(true); await expect(ask).toHaveCount(0);
  const order = page.url(); await page.getByRole("link", { name: "Keep looking" }).click(); await expect(page).toHaveURL(/\/shop$/); await expect.poll(() => did("page_view")).toBe(true); expect(JSON.stringify(await calls())).not.toContain("token"); await page.goBack(); await expect(page).toHaveURL(order); await expect.poll(() => clean().catch(() => false)).toBe(true);
  await page.goto("/bag"); await expect.poll(() => did("page_view")).toBe(true); await page.getByRole("link", { name: /^Order \d+$/ }).click(); await expect(page).toHaveURL(order); await expect.poll(() => clean().catch(() => false)).toBe(true);
  await page.goto("/privacy"); await expect(page.getByText(/Google Analytics and Meta also see/)).toBeVisible(); await page.getByRole("button", { name: "Visitor statistics" }).click(); await ask.getByRole("button", { name: "No, thank you" }).click(); await page.waitForLoadState(); await expect.poll(() => clean().catch(() => false)).toBe(true);
  await change(request, "store_settings?key=eq.tracking", { value: { ga4: "", pixel: "" } }); await staff(request, "/api/refresh", "owner");
});

test("strangers and customers cannot reach any of it, and without keys nothing is accepted", async ({ request }) => {
  for (const t of [key, await tokenOf(request, "shopper")]) {
    for (const table of ["outgoing_messages", "stock_alerts", "courier_bookings"]) { const r = await request.get(`${db}/rest/v1/${table}?select=*`, { headers: { apikey: key, authorization: `Bearer ${t}` } }); expect(r.ok() ? await r.json() : [], table).toEqual([]); }
    for (const [name, args] of [["claim_messages", { p_channels: ["email"] }], ["queue_stock_alerts", {}], ["tidy_up", {}], ["courier_news", { p_awb: "a", p_status: "DELIVERED" }], ["parcel_delivered", { p_id: crypto.randomUUID(), p_note: "x" }], ["claim_booking", { p_order: crypto.randomUUID() }], ["ask_for_stock", { p_product: crypto.randomUUID(), p_variant: null, p_email: "a@b.cd" }], ["tell_customer", { p_order: crypto.randomUUID(), p_kind: "placed", p_ref: "x" }]] as const) expect((await rpc(request, t, name, args)).ok(), name).toBe(false);
  }
  for (const [path, status] of [["/api/notify-me", 503], ["/api/parcel-news", 503]] as const) expect((await request.post(plain + path, { data: { email: "a@b.cd" } })).status(), path).toBe(status); expect((await request.get(`${plain}/api/cron`)).status()).toBe(401);
});
