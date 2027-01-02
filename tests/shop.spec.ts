import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { rupees, shop } from "../src/data/shop";

const pages = ["/", "/shop", "/shop?type=rings&sort=low", "/shop?q=lotvs&colour=Blue", "/shop?q=nothinglikethis", "/piece/test-cuff", "/piece/test-watch", "/piece/twin-strand-ring", "/bag", "/checkout", "/saved", "/made-to-order", "/help", "/contact", "/shipping", "/returns", "/terms", "/privacy", "/admin", "/piece/nothing-here"];
const ring = { price: 990 };
const addRing = async (page: Page, size = "14") => { await page.goto("/piece/twin-strand-ring"); await page.getByRole("radio", { name: size }).check(); await page.getByRole("button", { name: "Add to bag", exact: true }).click(); await expect(page.getByRole("heading", { name: "Added to bag" })).toBeVisible(); };
/** wa.me is never contacted: the address is read and the request is stopped. */
const catchWhatsapp = async (page: Page) => { await page.context().route("https://wa.me/**", (r) => r.fulfill({ body: "stopped" })); return page.context().waitForEvent("request", (r) => r.url().startsWith("https://wa.me/")).then((r) => new URL(r.url())); };

for (const url of pages) test(`${url} is accessible, fits the screen and has no errors`, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("404")) errors.push(m.text()); });
  await page.goto(url); await expect(page.locator("h1")).toHaveCount(1); await page.waitForLoadState("networkidle");
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  for (const width of [320, 390, 768, 1024, 1440, 1920]) { await page.setViewportSize({ width, height: 850 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0); }
  expect(errors).toEqual([]);
});

test("a customer can order a ring on WhatsApp", async ({ page }) => {
  await page.goto("/piece/twin-strand-ring");
  await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  await expect(page.getByText("Choose a ring size first.")).toBeVisible();
  await addRing(page); await page.getByRole("link", { name: "View bag" }).click(); await expect(page).toHaveURL(/\/bag$/);
  await page.getByRole("button", { name: "One more" }).click();
  await expect(page.getByLabel("Order total")).toContainText(rupees(ring.price * 2));
  await page.reload(); await expect(page.locator("#main").getByText("Ring size (Indian): 14")).toBeVisible();
  await page.getByRole("link", { name: "Check out" }).click();
  await page.getByRole("button", { name: "Write my order in WhatsApp" }).click();
  await expect(page.getByText("Enter a 10-digit Indian mobile number.")).toBeVisible(); await expect(page.getByLabel("Full name")).toBeFocused();
  await page.getByLabel("Full name").fill("Test Person"); await page.getByLabel("Mobile number").fill("+91 98765 43210");
  await page.getByLabel("House, street and area").fill("5 Test Street, T & Nagar"); await page.getByLabel("Town or city").fill("Chennai"); await page.getByLabel("PIN code").fill("600017");
  const wa = catchWhatsapp(page); await page.getByRole("button", { name: "Write my order in WhatsApp" }).click();
  const url = await wa, text = url.searchParams.get("text")!;
  expect(url.pathname).toBe(`/${shop.whatsapp}`);
  for (const part of ["2 x Twin strand ring (Ring size (Indian): 14)", `Total for pieces: ${rupees(ring.price * 2)}`, "5 Test Street, T & Nagar", "Chennai, Tamil Nadu 600017", "Phone: 9876543210"]) expect(text).toContain(part);
  await expect(page.getByText(/Your order KC-\w{5} is written/)).toBeVisible();
  await page.getByRole("button", { name: "I have sent it, empty my bag" }).click();
  await expect(page.getByText("Thank you.")).toBeVisible(); await expect(page.getByRole("link", { name: "Bag, 0 pieces" })).toBeVisible();
});

test("same ring in two sizes stays as two lines, and removing works", async ({ page }) => {
  await addRing(page, "14"); await addRing(page, "16"); await addRing(page, "16"); await page.goto("/bag");
  await expect(page.locator("#main .lines li")).toHaveCount(2); await expect(page.locator("#main .lines output")).toHaveText(["1", "2"]);
  await page.getByRole("button", { name: /^Remove/ }).first().click(); await expect(page.locator("#main .lines li")).toHaveCount(1);
});

test("a changed or broken bag in the browser cannot change prices or crash the page", async ({ page }) => {
  await page.goto("/"); await page.evaluate(() => localStorage.setItem("kurinji-v1", JSON.stringify({ bag: [{ slug: "twin-strand-ring", option: "14", qty: 9999, price: 1 }, { slug: "gone", qty: 1 }, { slug: "twin-strand-ring", option: "99", qty: 1 }, null], saved: ["gone", 5] })));
  await page.goto("/bag"); await expect(page.locator("#main .lines li")).toHaveCount(1); await expect(page.getByLabel("Order total")).toContainText(rupees(ring.price * 5));
  await expect(page.getByText("2 pieces in your bag can no longer be ordered")).toBeVisible(); await page.getByRole("button", { name: "OK" }).click(); await expect(page.getByText("can no longer be ordered")).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("kurinji-v1", "{broken")); await page.reload(); await expect(page.getByText("Your bag is empty.")).toBeVisible();
});

test("on a phone the filters are a sheet, and the bag and checkout keep their button in view", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 }); await page.goto("/shop"); const opener = page.getByRole("button", { name: "Filter" }), sheet = page.getByRole("dialog", { name: "Filters" });
  await opener.click(); await expect(sheet.getByRole("button", { name: "Close filters" })).toBeFocused(); await page.keyboard.press("Shift+Tab"); await expect(sheet.getByRole("button", { name: /^Show \d+ pieces$/ })).toBeFocused(); await page.keyboard.press("Tab"); await expect(sheet.getByRole("button", { name: "Close filters" })).toBeFocused();
  await sheet.getByRole("checkbox", { name: /^Silver/ }).click(); await expect(sheet.getByRole("button", { name: "Clear all" })).toBeVisible(); await page.keyboard.press("Escape"); await expect(sheet).toHaveCount(0); await expect(page.getByRole("button", { name: "Filter (1)" })).toBeFocused(); await expect(page.getByRole("button", { name: "Remove Silver" })).toBeVisible();
  await page.goto("/piece/lotus-pendant"); await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 }); await page.getByRole("button", { name: /^Add to bag/ }).last().click();
  await page.goto("/bag"); await expect(page.getByRole("link", { name: "Check out" })).toBeInViewport({ ratio: 1 }); await page.getByRole("link", { name: "Check out" }).click(); await expect(page.locator(".pay button[type=submit]")).toBeInViewport({ ratio: 1 });
  const app = await (await page.request.get("/manifest.webmanifest")).json(); expect(app.start_url).toBe("/shop"); for (const i of app.icons) expect((await page.request.get(i.src)).ok()).toBe(true);
});

test("with movement on, the shop works the same and settles", async ({ browser }) => {
  const page = await (await browser.newContext({ baseURL: "http://localhost:3000", viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" })).newPage(); await page.goto("/shop"); await page.waitForTimeout(2200);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  const heart = page.getByRole("button", { name: "Save Lotus pendant" }); await heart.click(); await expect(heart).toHaveAttribute("aria-pressed", "true"); await expect(page).toHaveURL(/\/shop$/);
  await page.getByRole("button", { name: "Add to bag, Lotus pendant" }).click(); const bag = page.getByRole("dialog", { name: "Added to bag" }); await expect(bag).toBeInViewport({ ratio: .99 }); await bag.getByRole("button", { name: "Close bag" }).click(); await expect(page.locator(".drawer")).toBeHidden(); await expect(page.getByRole("link", { name: "Bag, 1 piece" })).toBeVisible();
  // The photo of a piece grows into the one on its page, and the way back works too.
  const faults: string[] = []; page.on("pageerror", (e) => faults.push(e.message)); page.on("console", (m) => { if (m.type() === "error") faults.push(m.text()); });
  await page.evaluate(() => { const w = window as unknown as { moved: string[] }, start = document.startViewTransition.bind(document); w.moved = []; document.startViewTransition = ((x: never) => { const v = start(x); void v.ready.then(() => w.moved.push(...document.getAnimations().map((a) => (a.effect as KeyframeEffect).pseudoElement ?? "")), () => undefined); return v; }) as typeof document.startViewTransition; });
  await page.getByRole("link", { name: "Lotus pendant", exact: true }).click(); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lotus pendant"); await expect.poll(() => page.evaluate(() => (window as unknown as { moved: string[] }).moved.includes("::view-transition-group(pic-lotus-pendant)"))).toBe(true);
  await page.goBack(); await expect(page.getByRole("heading", { level: 1 })).toHaveText("All pieces"); await page.getByRole("link", { name: "Lotus studs", exact: true }).click(); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lotus studs"); expect(faults).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); await page.context().close();
});

test("shop filters, sorts and saves", async ({ page }) => {
  await page.goto("/shop"); await page.getByRole("navigation", { name: "Type of piece" }).getByRole("link", { name: "Rings", exact: true }).click();
  await expect(page.locator(".card")).toHaveCount(3);
  await page.getByLabel("Sort by").selectOption("low"); await expect(page).toHaveURL(/type=rings&sort=low/);
  await expect(page.locator(".card h3").first()).toHaveText("Twin strand ring");
  await page.getByRole("button", { name: "Filter" }).click(); await page.getByRole("checkbox", { name: /^Silver/ }).click(); await expect(page.locator(".card")).toHaveCount(1); await expect(page).toHaveURL(/colour=Silver/);
  await page.reload(); await expect(page.locator(".card h3")).toHaveText("Blue line band");
  await page.getByRole("button", { name: "Remove Silver" }).click(); await expect(page.locator(".card")).toHaveCount(3);
  await page.getByRole("button", { name: "Filter" }).click(); await page.getByLabel("Lowest price").fill("1,500"); await page.getByRole("button", { name: "Set price" }).click(); await expect(page.locator(".card")).toHaveCount(2); const show = page.getByRole("button", { name: "Show 2 pieces" }); if (await show.isVisible()) await show.click();
  await page.getByRole("button", { name: "Clear filters" }).click(); await expect(page.locator(".card")).toHaveCount(3);
  await page.getByRole("button", { name: "Save Twin strand ring" }).click(); await page.goto("/saved"); await expect(page.locator(".card")).toHaveCount(1);
});

test("search suggests while typing, forgives a wrong letter and remembers", async ({ page }) => {
  await page.goto("/"); await page.getByRole("button", { name: "Search", exact: true }).click(); const box = page.getByRole("dialog", { name: "Search the shop" });
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  await box.getByRole("searchbox").fill("lotus pendamt"); await expect(box.getByRole("link").first()).toContainText("Lotus pendant");
  await page.keyboard.press("Enter"); await expect(page).toHaveURL(/q=lotus(\+|%20)pendamt/); await expect(page.locator(".card h3").first()).toHaveText("Lotus pendant"); await expect(box).toBeHidden();
  await page.getByRole("button", { name: "Search", exact: true }).click(); await expect(box.getByRole("link", { name: "lotus pendamt" })).toBeVisible();
  await box.getByRole("searchbox").fill("zzzzzz"); await expect(box.getByText("Nothing matches")).toBeVisible();
  await page.keyboard.press("Escape"); await expect(box).toBeHidden();
});

test("the shop menu opens, closes with Escape and leads to an occasion", async ({ page }) => {
  await page.goto("/help"); const button = page.getByRole("button", { name: "Menu", exact: true }); await button.click();
  await expect(page.locator("#shop-menu").getByRole("link", { name: "Rings", exact: true })).toBeVisible(); await page.keyboard.press("Escape"); await expect(page.locator("#shop-menu")).toBeHidden(); await expect(button).toBeFocused();
  await button.click(); await page.locator("#shop-menu").getByRole("link", { name: "Wedding" }).click(); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wedding pieces"); await expect(page.locator("#shop-menu")).toBeHidden();
});

test("an empty bag and an empty list still offer pieces, and the bag suggests more", async ({ page }) => {
  for (const url of ["/bag", "/saved"]) { await page.goto(url); await expect(page.getByRole("region", { name: "You may like" }).locator(".card")).toHaveCount(4); }
  await page.goto("/piece/lotus-pendant"); await page.getByRole("button", { name: "Add to bag", exact: true }).click(); const more = page.getByRole("region", { name: "Goes well with it" }); await expect(more.getByRole("link")).toHaveCount(3);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  const name = (await more.getByRole("link").first().locator("span").nth(1).textContent())!; await more.getByRole("link").first().click(); await expect(page.getByRole("heading", { level: 1 })).toHaveText(name); await expect(page.locator(".drawer")).toBeHidden();
});

test("a list adds to the bag, and asks first when there is a choice", async ({ page }) => {
  await page.goto("/shop?q=test"); await page.getByRole("button", { name: "Add to bag, Test chain" }).click(); await expect(page.getByRole("heading", { name: "Added to bag" })).toBeVisible(); await page.getByRole("button", { name: "Close bag" }).click();
  await page.getByRole("button", { name: "Add to bag, Test cuff" }).click(); const sheet = page.getByRole("dialog", { name: "Test cuff" }); await expect(sheet).toBeVisible(); await expect(page.getByRole("button", { name: "Add to bag, Test watch" })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  await sheet.getByRole("button", { name: "Add to bag", exact: true }).click(); await expect(sheet.getByText("Choose a colour first.")).toBeVisible(); await sheet.getByRole("radio", { name: "Green" }).check(); await sheet.getByRole("radio", { name: "M", exact: true }).check(); await sheet.getByRole("button", { name: "Add to bag", exact: true }).click();
  await expect(sheet).toBeHidden(); await expect(page.getByRole("dialog").getByText("Colour: Green, Cuff size: M")).toBeVisible(); await page.getByRole("button", { name: "Close bag" }).click(); await expect(page.getByRole("link", { name: "Bag, 2 pieces" })).toBeVisible();
  await page.getByRole("button", { name: "Add to bag, Test cuff" }).click(); await sheet.getByRole("link", { name: "See all details" }).click(); await expect(page).toHaveURL(/piece\/test-cuff$/); await expect(sheet).toBeHidden();
});

test("on a phone the links stay at the bottom, and a piece keeps its button on the screen", async ({ page }) => {
  await page.goto("/piece/twin-strand-ring"); const bar = page.getByRole("navigation", { name: "Quick links" }), own = page.getByRole("button", { name: "Add to bag", exact: true }), low = page.locator(".buy-bar");
  await own.scrollIntoViewIfNeeded(); await own.evaluate((e) => e.scrollIntoView({ block: "center" })); await expect(low).toHaveCount(0); await expect(bar).toBeVisible();
  // Half under the bottom menu counts as away.
  await own.evaluate((e) => scrollBy(0, e.getBoundingClientRect().bottom - innerHeight + 30)); await expect(low).toBeVisible(); await expect(bar).toBeHidden(); await own.evaluate((e) => scrollBy(0, e.getBoundingClientRect().bottom - innerHeight + 80)); await expect(low).toHaveCount(0); await expect(bar).toBeVisible();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await expect(low).toBeVisible(); await expect(bar).toBeHidden(); await low.getByRole("button", { name: "Choose a ring size, Twin strand ring" }).click(); await expect(page.getByText("Choose a ring size first.")).toBeInViewport();
  await page.getByRole("radio", { name: "14" }).check(); await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await low.getByRole("button", { name: "Add to bag, Twin strand ring" }).click(); await expect(page.getByRole("heading", { name: "Added to bag" })).toBeVisible();
  await page.goto("/shop"); await page.getByRole("button", { name: "Search", exact: true }).click(); await expect(page.getByRole("dialog", { name: "Search the shop" })).toBeVisible(); await page.keyboard.press("Escape"); await page.evaluate(() => scrollTo(0, 0));
  const [card, nav] = await Promise.all([page.locator(".card").first().boundingBox(), bar.boundingBox()]); expect(card!.y + card!.height).toBeLessThan(nav!.y);
  await page.setViewportSize({ width: 1280, height: 800 }); await expect(bar).toBeHidden(); await expect(page.getByRole("link", { name: "Bag, 1 piece" })).toBeVisible();
});

test("each colour and size has its own price and stock", async ({ page }) => {
  await page.goto("/piece/test-cuff"); const buy = page.locator(".buy");
  await expect(buy).toContainText("From ₹1,500"); await expect(buy).toContainText("25% off"); await expect(page.getByText("Lovely weight")).toBeVisible(); await expect(page.getByText("Yes, at the side.")).toBeVisible(); await expect(page.getByText("Not answered yet?")).toHaveCount(0);
  await page.getByRole("button", { name: "Add to bag", exact: true }).click(); await expect(page.getByText("Choose a colour first.")).toBeVisible();
  await page.getByRole("radio", { name: "Red" }).check(); await page.getByRole("radio", { name: "S", exact: true }).check(); await expect(buy).toContainText("Only 2 left");
  await page.getByRole("button", { name: "One more" }).click(); await expect(page.getByRole("button", { name: "One more" })).toBeDisabled();
  await page.getByRole("radio", { name: "Green" }).check(); await expect(page.getByRole("radio", { name: /^S ?, sold out/ })).toBeDisabled(); await expect(page.getByRole("radio", { name: /^S ?, sold out/ })).not.toBeChecked();
  await page.getByRole("radio", { name: "M", exact: true }).check(); await expect(buy).toContainText("₹1,800"); await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  await page.goto("/bag"); await expect(page.locator("#main").getByText("Colour: Green, Cuff size: M")).toBeVisible(); await expect(page.getByLabel("Order total")).toContainText("₹1,800");
});

test("a sold-out piece cannot be added, pictures enlarge, and recent looks appear", async ({ page }) => {
  await page.goto("/piece/test-watch"); await expect(page.getByText("Leave your email below")).toBeVisible(); await expect(page.getByRole("button", { name: "Add to bag", exact: true })).toHaveCount(0);
  await page.goto("/piece/lotus-pendant"); await expect(page.getByRole("region", { name: "You looked at" }).getByText("Test watch")).toBeVisible();
  await page.locator(".gallery-main:not([inert])").click(); await expect(page.getByRole("dialog", { name: "Enlarged picture" })).toBeVisible(); await page.getByRole("button", { name: "Close enlarged picture" }).click(); await expect(page.getByRole("dialog", { name: "Enlarged picture" })).toBeHidden();
  // Swiping and the small pictures both move to the next one, and only the one in view can be pressed.
  const on = (n: number) => expect(page.getByRole("button", { name: `Show picture ${n} of 2` })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".slides").evaluate((e) => e.scrollTo({ left: e.clientWidth })); await on(2); await expect(page.locator(".gallery-main:not([inert])")).toHaveCount(1); await page.getByRole("button", { name: "Show picture 1 of 2" }).click(); await on(1);
  await expect(page.getByRole("region", { name: "Goes well with" }).locator(".card")).toHaveCount(4);
});

test("visitors and customers cannot see, buy or change what they should not", async ({ request }) => {
  const db = process.env.NEXT_PUBLIC_SHOP_DB_URL!, key = process.env.NEXT_PUBLIC_SHOP_DB_KEY!, as = (token: string) => ({ apikey: key, authorization: `Bearer ${token}` }), rpc = (name: string, data: object, token = key) => request.post(`${db}/rest/v1/rpc/${name}`, { headers: as(token), data });
  const { access_token: shopper } = await (await request.post(`${db}/auth/v1/token?grant_type=password`, { headers: { apikey: key }, data: { email: "shopper@demo.test", password: "demo-password-1" } })).json();
  const all = await (await rpc("shop_catalogue", {})).json(), sample = all.find((p: { sample: boolean }) => p.sample).id;
  expect(all.map((p: { slug: string }) => p.slug)).not.toContain("test-older");
  // Private tables give nothing, and nothing can be written, whoever asks.
  for (const token of [key, shopper]) {
    for (const t of ["products", "store_orders", "store_order_items", "promo_codes", "refunds", "payment_transactions", "shipments", "store_inventory_logs", "rate_limits", "store_admins", "order_notes", "shop_visits"]) { const r = await request.get(`${db}/rest/v1/${t}?select=*`, { headers: as(token) }); expect(r.ok() ? await r.json() : [], t).toEqual([]); }
    for (const [t, change] of [["products", { price_paise: 100 }], ["store_settings", { value: {} }], ["promo_codes", { is_active: true }], ["store_orders", { payment_status: "paid" }]] as const) { const r = await request.patch(`${db}/rest/v1/${t}?${t === "store_settings" ? "key=neq.x" : "id=not.is.null"}`, { headers: { ...as(token), prefer: "return=representation" }, data: change }); expect(r.ok() ? await r.json() : [], t).toEqual([]); }
    for (const [name, args] of [["place_order", { p: {} }], ["price_cart", { p: { items: [] } }], ["confirm_paid_order_and_decrement_stock", { p_order_id: sample, p_payment_id: "x" }], ["claim_refund", { p_id: sample }], ["settle_refund", { p_id: sample, p_ok: true, p_ref: "x" }], ["release_unpaid_order", { p_order: sample }], ["move_stock", { p_product: sample, p_variant: null, p_delta: 5, p_reason: "x", p_event: "x" }], ["adjust_stock", { p_product: sample, p_variant: null, p_delta: 5, p_reason: "x" }],
      ["save_product", { p_id: sample, p: { name: "Hacked", price_paise: 100, images: [{ src: "/x" }], stock: 1, was: 0, variants: [] } }], ["cancel_order_item", { p_item: sample, p_reason: "x" }], ["list_staff", {}], ["set_staff", { p_email: "shopper@demo.test", p_role: "owner" }], ["list_customers", {}], ["shop_report", { p_days: 30 }], ["parcel_came_back", { p_id: sample, p_reason: "xxx", p_restock: true }], ["write_review", { p_item: sample, p_rating: 5, p_title: "", p_body: "" }]] as const) expect((await rpc(name, args, token)).ok(), name).toBe(false);
    expect((await request.post(`${db}/rest/v1/store_admins`, { headers: as(token), data: { user_id: sample } })).ok()).toBe(false);
  }
});

test("without the server key the shop still works and orders go through WhatsApp", async ({ page, request }) => {
  const at = "http://localhost:3002"; expect((await request.post(`${at}/api/quote`, { data: { items: [] } })).status()).toBe(503);
  await page.goto(`${at}/piece/test-chain`); await page.getByRole("button", { name: "Add to bag", exact: true }).click(); await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click();
  await expect(page.getByRole("button", { name: "Write my order in WhatsApp" })).toBeVisible(); await expect(page.getByLabel("Coupon code")).toHaveCount(0);
});

test("a made-to-order request opens WhatsApp", async ({ page }) => {
  await page.goto("/made-to-order"); await page.getByRole("button", { name: /Write my request/ }).click(); await expect(page.getByText("Describe the piece in a few words.")).toBeVisible();
  await page.getByLabel("Your idea").fill("Lotus set for a wedding"); const wa = catchWhatsapp(page); await page.getByRole("button", { name: /Write my request/ }).click();
  expect((await wa).searchParams.get("text")).toContain("Idea: Lotus set for a wedding");
});
