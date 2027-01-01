import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const db = process.env.NEXT_PUBLIC_SHOP_DB_URL!, key = process.env.NEXT_PUBLIC_SHOP_DB_KEY!, service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const as = (token: string) => ({ apikey: key, authorization: `Bearer ${token}` }), root = { apikey: service, authorization: `Bearer ${service}` };
const get = async (r: APIRequestContext, path: string, headers: Record<string, string> = root) => (await r.get(`${db}/rest/v1/${path}`, { headers })).json();
const rpc = (r: APIRequestContext, token: string, name: string, data: object) => r.post(`${db}/rest/v1/rpc/${name}`, { headers: as(token), data });
const good = async (p: Promise<{ ok(): boolean; text(): Promise<string> }>) => { const r = await p; expect(r.ok(), await r.text()).toBe(true); return r; };
const pass = "demo-password-1", address = { name: "Test Person", phone: "9876543210", email: "", address: "5 Test Street, T Nagar", city: "Chennai", state: "Tamil Nadu", pin: "600017" };
/** A customer with a new email, made without the site. */
const newcomer = async (r: APIRequestContext) => { const email = `c${crypto.randomUUID().slice(0, 8)}@demo.test`, d = await (await r.post(`${db}/auth/v1/signup`, { headers: { apikey: key }, data: { email, password: pass } })).json(); return { email, token: d.access_token as string, id: d.user.id as string }; };
const ownerToken = async (r: APIRequestContext) => (await (await r.post(`${db}/auth/v1/token?grant_type=password`, { headers: { apikey: key }, data: { email: "owner@demo.test", password: pass } })).json()).access_token as string;
const signIn = async (page: Page, email: string) => { await page.goto("/account"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill(pass); await page.getByRole("button", { name: "Sign in" }).click(); await expect(page.getByText(`Signed in as ${email}.`)).toBeVisible(); };
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Your account" }).getByRole("button", { name }).click();
const said = (page: Page) => page.locator(".adm-msg");
const accessible = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
const fits = async (page: Page) => { for (const width of [320, 360, 390, 768, 1024, 1440]) { await page.setViewportSize({ width, height: 850 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0); } await page.setViewportSize({ width: 390, height: 844 }); };
let ip = 1;
/** Buys one Test chain for cash. */
const buy = async (r: APIRequestContext, token = "", to: Partial<typeof address> = {}) => {
  const [p] = await get(r, "products?slug=eq.test-chain&select=id"), items = [{ product_id: p.id, quantity: 1 }], where = { ...address, ...to };
  const q = await (await r.post("/api/quote", { data: { items, pincode: where.pin, payment_method: "cod" } })).json();
  const o = await (await good(r.post("/api/order", { headers: { "x-forwarded-for": `10.1.0.${ip++}`, ...(token && { authorization: `Bearer ${token}` }) }, data: { address: where, payment_method: "cod", key: crypto.randomUUID(), items, expected: q.total_paise } })) as never as { json(): Promise<{ id: string; token: string; number: number; mine: boolean }> }).json();
  return { ...o, item: (await get(r, `store_order_items?order_id=eq.${o.id}&select=id,net_paise`))[0] as { id: string; net_paise: number } };
};
const deliver = async (r: APIRequestContext, owner: string, item: string, status = "delivered") => {
  await good(rpc(r, owner, "advance_order_item", { p_item: item, p_status: "packed" })); const id = await (await rpc(r, owner, "create_shipment", { p_items: [item], p_courier: "Test Courier", p_tracking: "TC999" })).json();
  if (status === "delivered") await good(rpc(r, owner, "update_shipment", { p_id: id, p_status: "delivered", p_note: "Handed over" }));
};
const stock = async (r: APIRequestContext) => (await get(r, "products?slug=eq.test-chain&select=stock_quantity"))[0].stock_quantity as number;

test("create an account, sign out and in again, and sign in with a mobile code", async ({ page }) => {
  await page.goto("/");
  // The logo and the four buttons share one line on every phone.
  for (const width of [320, 344, 360, 390, 412, 430, 600]) { await page.setViewportSize({ width, height: 850 }); const [logo, tools] = await Promise.all([page.locator(".brand").boundingBox(), page.locator(".head-tools").boundingBox()]); expect(tools!.y, `${width}px`).toBeLessThan(logo!.y + logo!.height); expect(logo!.x + logo!.width, `${width}px`).toBeLessThanOrEqual(tools!.x + 1); }
  await page.setViewportSize({ width: 390, height: 844 }); await page.getByRole("link", { name: "Your account", exact: true }).click(); await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible(); await accessible(page); await fits(page);
  const email = `new${Date.now()}@demo.test`; await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill("wrong-password"); await page.getByRole("button", { name: "Sign in" }).click(); await expect(page.getByText("That email or password is not right.")).toBeVisible();
  await page.getByRole("button", { name: "Create an account" }).click(); await page.getByLabel("Your name").fill("Asha Devi"); await page.getByLabel("Password").fill("short"); await page.getByRole("button", { name: "Create account", exact: true }).click(); await expect(page.getByText("Use at least 8 characters for the password.")).toBeVisible();
  await page.getByLabel("Password").fill(pass); await page.getByRole("button", { name: "Create account", exact: true }).click(); await expect(page.getByText("Orders you place while signed in appear here.")).toBeVisible();
  await tab(page, "Your details"); await expect(page.getByLabel("Full name")).toHaveValue("Asha Devi"); await page.getByLabel("Mobile number").fill("123"); await page.getByRole("button", { name: "Save details" }).click(); await expect(said(page)).toHaveText("Enter a 10-digit Indian mobile number.");
  await page.getByLabel("Mobile number").fill("+91 98765 00001"); await page.getByRole("button", { name: "Save details" }).click(); await expect(said(page)).toHaveText("Your details are saved."); await accessible(page); await fits(page);
  await page.getByLabel("New password").fill("another-password-2"); await page.getByRole("button", { name: "Change password" }).click(); await expect(said(page)).toHaveText("Your password is changed.");
  await page.getByRole("button", { name: "Sign out" }).click(); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill("another-password-2"); await page.getByRole("button", { name: "Sign in" }).click(); await expect(page.getByText(`Signed in as ${email}.`)).toBeVisible(); await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Use my mobile number" }).click(); await page.getByLabel("Mobile number").fill("90000 00001"); await page.getByRole("button", { name: "Send the code" }).click();
  await page.getByLabel("6-digit code").fill("000000"); await page.getByRole("button", { name: "Sign in" }).click(); await expect(page.getByText("That code is wrong or too old.")).toBeVisible();
  await page.getByLabel("6-digit code").fill("123456"); await page.getByRole("button", { name: "Sign in" }).click(); await expect(page.getByText("Signed in as +919000000001.")).toBeVisible();
});

test("an order placed as a guest joins the account, and checkout then remembers the address", async ({ page, request }) => {
  const me = await newcomer(request), guest = await buy(request); expect(guest.mine).toBe(false);
  await page.goto("/bag"); await page.evaluate((o) => localStorage.setItem("kurinji-v1", JSON.stringify({ orders: [o] })), { id: guest.id, token: guest.token, number: guest.number });
  await signIn(page, me.email); await page.getByRole("button", { name: "Add to my account" }).click(); await expect(said(page)).toHaveText("1 order is now in your account."); await expect(page.getByRole("listitem", { name: `Order ${guest.number}` })).toContainText("Being packed"); await accessible(page); await fits(page);
  // Someone else with the link can look, but can no longer take the order.
  const other = await newcomer(request); expect(await (await rpc(request, other.token, "claim_order", { p_id: guest.id, p_token: guest.token })).json()).toBe(false);
  await tab(page, "Addresses"); await page.getByRole("button", { name: "Add an address" }).click(); await page.getByRole("button", { name: "Save address" }).click(); await expect(page.getByLabel("Full name")).toBeFocused();
  await page.getByLabel("Full name").fill("Asha Devi"); await page.getByLabel("Mobile number").fill("9876512345"); await page.getByLabel("House, street and area").fill("12 Lake View Road"); await page.getByLabel("Town or city").fill("Madurai"); await page.getByLabel("PIN code").fill("625001"); await accessible(page); await page.getByRole("button", { name: "Save address" }).click(); await expect(said(page)).toHaveText("Address saved."); await accessible(page);
  await tab(page, "Orders"); await page.getByRole("button", { name: `Order ${guest.number} again` }).click(); await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click();
  await expect(page.getByLabel("Town or city")).toHaveValue("Madurai"); await expect(page.getByLabel("Email (optional)")).toHaveValue(me.email); await expect(page.getByText("Keep this address in my account")).toHaveCount(0);
  await page.getByLabel("Deliver to").selectOption({ label: "Another address" }); await expect(page.getByLabel("Town or city")).toHaveValue(""); await page.getByLabel("House, street and area").fill("7 Temple Street"); await page.getByLabel("Town or city").fill("Salem"); await page.getByRole("textbox", { name: "PIN code" }).fill("636001"); await expect(page.getByLabel("Keep this address in my account")).toBeChecked();
  await page.getByRole("radio", { name: /^Cash on delivery/ }).check(); await accessible(page); await page.getByRole("button", { name: "Place order" }).click(); await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Order \d+$/); const number = (await page.getByRole("heading", { level: 1 }).textContent())!;
  // It is in the account, and this device keeps no link to it.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("kurinji-v1")!).orders)).toEqual([]);
  await page.goto("/account"); await expect(page.getByRole("listitem", { name: number })).toBeVisible(); await tab(page, "Addresses"); await expect(page.getByText("7 Temple Street")).toBeVisible();
  page.on("dialog", (d) => d.accept()); await page.getByRole("button", { name: "Remove the address in Salem" }).click(); await expect(page.getByText("7 Temple Street")).toHaveCount(0);
});

test("saved pieces follow the customer to another device and leave a shared one", async ({ browser, request }) => {
  const me = await newcomer(request), one = await (await browser.newContext()).newPage(), two = await (await browser.newContext()).newPage(), list = () => get(request, `wishlist_items?user_id=eq.${me.id}&select=products(slug)`).then((l) => l.map((x: { products: { slug: string } }) => x.products.slug).sort());
  await one.goto("/piece/lotus-pendant"); await one.getByRole("button", { name: "Save Lotus pendant" }).first().click(); await signIn(one, me.email); await expect.poll(list).toEqual(["lotus-pendant"]);
  await two.goto("/piece/lotus-studs"); await two.getByRole("button", { name: "Save Lotus studs" }).first().click(); await signIn(two, me.email); await expect.poll(list).toEqual(["lotus-pendant", "lotus-studs"]); await expect(two.getByRole("link", { name: "Saved pieces, 2" })).toBeVisible();
  await two.goto("/piece/lotus-pendant"); await two.getByRole("button", { name: "Save Lotus pendant" }).first().click(); await expect.poll(list).toEqual(["lotus-studs"]);
  await one.goto("/saved"); await expect(one.getByRole("heading", { name: "Lotus studs" })).toBeVisible(); await expect(one.getByRole("heading", { name: "Lotus pendant" })).toHaveCount(0);
  await one.goto("/account"); await one.getByRole("button", { name: "Sign out" }).click(); await expect(one.getByRole("link", { name: "Saved pieces, 0" })).toBeVisible(); expect(await list()).toEqual(["lotus-studs"]);
});

test("a return for a refund, from asking to money back", async ({ page, browser, request }) => {
  const me = await newcomer(request), owner = await ownerToken(request), o = await buy(request, me.token), name = `Order ${o.number}`; expect(o.mine).toBe(true); await deliver(request, owner, o.item.id);
  await signIn(page, me.email); const mine = page.getByRole("listitem", { name }); await expect(mine).toContainText("Delivered"); await mine.getByRole("button", { name: "Return or exchange Test chain" }).click(); await page.getByLabel("Why?").selectOption("The size or fit is wrong"); await page.getByLabel("Tell us more (optional)").fill("Too long for me"); await accessible(page); await page.getByRole("button", { name: "Send request" }).click();
  await expect(said(page)).toHaveText("We have your request for Test chain. We will answer soon."); await expect(mine).toContainText("You asked for a refund."); expect((await rpc(request, me.token, "request_return", { p_item: o.item.id, p_kind: "refund", p_reason: "Again" })).ok()).toBe(false);
  const shop = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); shop.on("dialog", (d) => d.accept()); await shop.goto("/admin"); await shop.getByLabel("Email").fill("owner@demo.test"); await shop.getByLabel("Password").fill(pass); await shop.getByRole("button", { name: "Sign in" }).click(); await shop.getByRole("button", { name: "Admin screens" }).click(); await shop.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Orders" }).click();
  await shop.getByRole("button", { name: /^Returns/ }).click(); const one = shop.getByRole("listitem", { name, exact: true }); await expect(one).toContainText("“Too long for me”"); await accessible(shop); await fits(shop);
  await one.getByRole("button", { name: "Decline" }).click(); await expect(said(shop)).toHaveText("Tell the customer why."); await one.getByLabel("Note to the customer").fill("Send it to our Chennai address."); await one.getByRole("button", { name: "Accept the return" }).click(); await expect(one).toContainText("Waiting for the parcel.");
  await page.reload(); await expect(mine).toContainText("Return accepted. Please send the piece back to us. Send it to our Chennai address.");
  const before = await stock(request); await one.getByLabel("It can be sold again").check(); await one.getByRole("button", { name: "It arrived, refund it", exact: true }).click(); await expect(said(shop)).toHaveText("The piece is back. Send the refund next."); expect(await stock(request)).toBe(before + 1);
  await shop.getByRole("button", { name: /^To do/ }).click(); expect(await get(request, `refunds?order_id=eq.${o.id}&select=amount_paise,reason`)).toEqual([{ amount_paise: o.item.net_paise, reason: "Returned" }]); await one.getByLabel("Reference of your UPI or bank transfer").fill("UPI123456"); await one.getByRole("button", { name: "I have sent the refund" }).click(); await expect(said(shop)).toContainText("is sent.");
  expect((await get(request, `store_order_items?id=eq.${o.item.id}&select=status`))[0].status).toBe("refunded"); await page.reload(); await expect(mine).toContainText("Your refund is on its way or done.");
});

test("exchanges, refusals and the time limit", async ({ request }) => {
  const me = await newcomer(request), owner = await ownerToken(request), status = async (id: string) => (await get(request, `store_order_items?id=eq.${id}&select=status`))[0].status;
  const a = await buy(request, me.token), ask = (item: string, kind = "exchange") => rpc(request, me.token, "request_return", { p_item: item, p_kind: kind, p_reason: "It is damaged" }), id = async (item: string) => (await get(request, `return_requests?item_id=eq.${item}&select=id`))[0].id;
  expect((await ask(a.item.id)).ok()).toBe(false); await deliver(request, owner, a.item.id); await good(ask(a.item.id)); const ra = await id(a.item.id), before = await stock(request);
  expect((await rpc(request, owner, "receive_return", { p_id: ra, p_restock: true, p_refund: true })).ok()).toBe(false); await good(rpc(request, owner, "decide_return", { p_id: ra, p_approve: true })); await good(rpc(request, owner, "receive_return", { p_id: ra, p_restock: false, p_refund: false }));
  await good(rpc(request, owner, "send_exchange", { p_id: ra, p_note: "Test Courier TC1000" })); expect(await status(a.item.id)).toBe("replaced"); expect(await stock(request)).toBe(before - 1); expect((await rpc(request, owner, "send_exchange", { p_id: ra, p_note: "Test Courier TC1000" })).ok()).toBe(false); expect(await get(request, `refunds?order_id=eq.${a.id}`)).toEqual([]);
  const b = await buy(request, me.token); await deliver(request, owner, b.item.id); await good(ask(b.item.id, "refund")); await good(rpc(request, owner, "decide_return", { p_id: await id(b.item.id), p_approve: false, p_note: "It was worn." })); expect(await status(b.item.id)).toBe("delivered");
  const mine = await (await rpc(request, me.token, "my_orders", {})).json(); expect(mine.find((x: { id: string }) => x.id === b.id).items[0]).toMatchObject({ return_until: null, return: { status: "declined", note: "It was worn." } });
  const c = await buy(request, me.token); await deliver(request, owner, c.item.id); expect((await request.patch(`${db}/rest/v1/store_order_items?id=eq.${c.item.id}`, { headers: root, data: { delivered_at: new Date(Date.now() - 8 * 864e5).toISOString() } })).ok()).toBe(true);
  const late = await ask(c.item.id); expect(late.ok()).toBe(false); expect((await late.json()).message).toBe("The time to return this piece is over.");
});

test("one customer cannot reach another's things, and customers cannot act as staff", async ({ request }) => {
  const a = await newcomer(request), b = await newcomer(request), owner = await ownerToken(request), o = await buy(request, a.token); await deliver(request, owner, o.item.id);
  const row = { name: "Asha", phone: "9876543210", address: "12 Lake View Road", city: "Madurai", state: "Tamil Nadu", pincode: "625001" }; await good(request.post(`${db}/rest/v1/addresses`, { headers: as(a.token), data: row }));
  await good(rpc(request, a.token, "request_return", { p_item: o.item.id, p_kind: "refund", p_reason: "Damaged" }));
  for (const token of [b.token, key]) {
    for (const t of ["addresses", "customer_profiles", "wishlist_items", "return_requests", "invoices", "invoice_counters", "store_orders"]) { const r = await request.get(`${db}/rest/v1/${t}?select=*`, { headers: as(token) }); expect(r.ok() ? await r.json() : [], t).toEqual([]); }
    expect((await request.post(`${db}/rest/v1/addresses`, { headers: as(token), data: { ...row, user_id: a.id } })).ok()).toBe(false); expect((await request.post(`${db}/rest/v1/wishlist_items`, { headers: as(token), data: { user_id: a.id, product_id: crypto.randomUUID() } })).ok()).toBe(false);
    const r = await request.patch(`${db}/rest/v1/addresses?user_id=eq.${a.id}`, { headers: { ...as(token), prefer: "return=representation" }, data: { city: "Hacked" } }); expect(r.ok() ? await r.json() : []).toEqual([]);
    const id = (await get(request, `return_requests?item_id=eq.${o.item.id}&select=id`))[0].id;
    for (const [name, args] of [["request_return", { p_item: o.item.id, p_kind: "refund", p_reason: "Mine" }], ["decide_return", { p_id: id, p_approve: true }], ["receive_return", { p_id: id, p_restock: true, p_refund: true }], ["send_exchange", { p_id: id, p_note: "TC1234" }], ["issue_invoice", { p_order: o.id }]] as const) expect((await rpc(request, token, name, args)).ok(), name).toBe(false);
  }
  expect(await (await rpc(request, b.token, "my_orders", {})).json()).toEqual([]); expect((await rpc(request, key, "my_orders", {})).ok()).toBe(false); expect(await (await rpc(request, b.token, "claim_order", { p_id: (await buy(request)).id, p_token: crypto.randomUUID() })).json()).toBe(false);
  // The customer cannot approve their own return either, and a made-up sign-in is only a guest.
  expect((await rpc(request, a.token, "decide_return", { p_id: (await get(request, `return_requests?item_id=eq.${o.item.id}&select=id`))[0].id, p_approve: true })).ok()).toBe(false); expect((await buy(request, "eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.x")).mine).toBe(false);
  for (const bad of ["", `?token=${crypto.randomUUID()}`]) expect((await request.get(`/order/${o.id}/invoice${bad}`)).status()).toBe(404);
  for (let i = 0; i < 9; i++) await good(request.post(`${db}/rest/v1/addresses`, { headers: as(a.token), data: row })); expect((await request.post(`${db}/rest/v1/addresses`, { headers: as(a.token), data: row })).ok()).toBe(false);
});

test("invoices: numbered in order, without tax until there is a GSTIN, and fixed once made", async ({ page, request }) => {
  const owner = await ownerToken(request), a = await buy(request); expect((await request.get(`/order/${a.id}/invoice?token=${a.token}`)).status()).toBe(404); await deliver(request, owner, a.item.id, "shipped");
  await page.goto(`/order/${a.id}?token=${a.token}`); await page.getByRole("link", { name: /^Invoice KC\/\d\d-\d\d\/\d{4}$/ }).click(); const sheet = page.locator(".invoice"); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice"); await expect(sheet).not.toContainText("CGST"); await expect(sheet).toContainText("Delivery"); await accessible(page); await fits(page);
  await page.goto("/admin"); await page.getByLabel("Email").fill("owner@demo.test"); await page.getByLabel("Password").fill(pass); await page.getByRole("button", { name: "Sign in" }).click(); await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Products" }).click();
  await page.getByRole("button", { name: "Edit Test chain" }).click(); await page.getByLabel("GST rate in percent").fill("3"); await page.getByLabel("HSN code (optional)").fill("7117"); await page.getByRole("button", { name: "Save product" }).click(); await expect(said(page)).toHaveText("Test chain is saved.");
  await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Delivery and payment" }).click(); await page.getByLabel("GSTIN (optional)").fill("123"); await page.getByRole("button", { name: "Save invoice details" }).click(); await expect(said(page)).toContainText("A GSTIN has 15 letters and digits");
  await page.getByLabel("GSTIN (optional)").fill("33abcde1234f1z5"); await page.getByLabel("Business address").fill("1 Shop Street\nChennai 600001"); await page.getByRole("button", { name: "Save invoice details" }).click(); await expect(said(page)).toHaveText("Invoice details saved."); await accessible(page); await fits(page);
  const near = await buy(request), far = await buy(request, "", { city: "Bengaluru", state: "Karnataka", pin: "625001" }); await deliver(request, owner, near.item.id, "shipped"); await deliver(request, owner, far.item.id, "shipped");
  await page.goto(`/order/${near.id}/invoice?token=${near.token}`); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tax invoice"); await expect(sheet).toContainText("GSTIN 33ABCDE1234F1Z5"); await expect(sheet.locator("tbody tr").first()).toContainText("7117"); await expect(sheet.locator("tbody tr").first()).toContainText("₹13.11₹13.11₹900"); await accessible(page); await fits(page);
  await page.goto(`/order/${far.id}/invoice?token=${far.token}`); await expect(sheet).toContainText("IGST"); await expect(sheet).toContainText("₹26.21"); await expect(sheet).not.toContainText("CGST");
  await page.goto(`/order/${a.id}/invoice?token=${a.token}`); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice");
  const n = (await get(request, "invoices?select=number&order=number")).map((x: { number: string }) => Number(x.number.split("/")[2])); expect(n).toEqual(n.map((_: number, i: number) => i + 1));
});

test("deleting an account removes the person and keeps the order; an admin cannot do it", async ({ page, request }) => {
  const me = await newcomer(request), o = await buy(request, me.token); await signIn(page, me.email); await tab(page, "Your details"); page.on("dialog", (d) => d.accept()); await page.getByRole("button", { name: "Delete my account" }).click(); await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
  expect((await get(request, `store_orders?id=eq.${o.id}&select=user_id`))[0].user_id).toBeNull(); expect((await request.post(`${db}/auth/v1/token?grant_type=password`, { headers: { apikey: key }, data: { email: me.email, password: pass } })).ok()).toBe(false);
  expect((await rpc(request, await ownerToken(request), "delete_my_account", {})).ok()).toBe(false);
});
