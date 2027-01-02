import { createHmac } from "node:crypto";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const db = process.env.NEXT_PUBLIC_SHOP_DB_URL!, service = process.env.SUPABASE_SERVICE_ROLE_KEY!, headers = { apikey: service, authorization: `Bearer ${service}` };
const get = async (r: APIRequestContext, path: string) => (await r.get(`${db}/rest/v1/${path}`, { headers })).json();
const patch = async (r: APIRequestContext, path: string, data: object) => expect((await r.patch(`${db}/rest/v1/${path}`, { headers, data })).ok()).toBe(true);
const stock = async (r: APIRequestContext, slug: string) => (await get(r, `products?slug=eq.${slug}&select=stock_quantity`))[0].stock_quantity as number;
const idOf = async (r: APIRequestContext, slug: string) => (await get(r, `products?slug=eq.${slug}&select=id`))[0].id as string;
const address = { name: "Test Person", phone: "9876543210", email: "", address: "5 Test Street, T Nagar", city: "Chennai", state: "Tamil Nadu", pin: "600017" };
const key = () => crypto.randomUUID();
/** One order by hand. Each caller gets its own address, so the limit on tries does not mix the tests up. */
let ip = 1;
const order = (r: APIRequestContext, data: object) => r.post("/api/order", { headers: { "x-forwarded-for": `10.0.0.${ip++}` }, data: { address, payment_method: "razorpay", key: key(), ...data } });
const webhook = (r: APIRequestContext, event: string, payload: object, secret = process.env.RAZORPAY_WEBHOOK_SECRET!) => { const data = JSON.stringify({ event, payload }); return r.post("/api/pay/webhook", { headers: { "x-razorpay-signature": createHmac("sha256", secret).update(data).digest("hex"), "content-type": "application/json" }, data }); };
const captured = (order_id: string, amount: number, id = `pay_${key().slice(0, 8)}`) => ({ payment: { entity: { id, order_id, amount, currency: "INR", status: "captured" } } });
const accessible = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
const fits = async (page: Page) => { for (const width of [320, 390, 768, 1024, 1440]) { await page.setViewportSize({ width, height: 850 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0); } await page.setViewportSize({ width: 390, height: 844 }); };
const addChain = async (page: Page) => { await page.goto("/piece/test-chain"); await page.getByRole("button", { name: "Add to bag", exact: true }).click(); await expect(page.getByRole("heading", { name: "Added to bag" })).toBeVisible(); };
const fill = async (page: Page, phone = "98765 43210", pin = "600017") => { await page.getByLabel("Full name").fill("Test Person"); await page.getByLabel("Mobile number").fill(phone); await page.getByLabel("House, street and area").fill("5 Test Street, T Nagar"); await page.getByLabel("Town or city").fill("Chennai"); await page.getByRole("textbox", { name: "PIN code" }).fill(pin); };
/** Stands in for Razorpay's window. `ways` says what the customer does each time it opens. */
const razorpay = async (page: Page, ways: string[]) => {
  await page.exposeFunction("customerPays", async (order_id: string) => { const way = ways.shift(); return way === "pay" ? (await page.request.post(`${db}/razorpay/v1/simulate-payment`, { data: { order_id } })).json() : way === "forge" ? { razorpay_order_id: order_id, razorpay_payment_id: "pay_forged", razorpay_signature: "0".repeat(64) } : null; });
  await page.route("https://checkout.razorpay.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "window.Razorpay = function (o) { this.open = async () => { const a = await window.customerPays(o.order_id); a ? o.handler(a) : o.modal.ondismiss(); }; };" }));
};
const signIn = async (page: Page, tab: string) => { await page.goto("/admin"); await page.getByLabel("Email").fill("owner@demo.test"); await page.getByLabel("Password").fill("demo-password-1"); await page.getByRole("button", { name: "Sign in" }).click(); await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: tab }).click(); };
let codOrder = 0, paidOrder = 0;

test("the bag drawer, save for later and delivery cost", async ({ page }) => {
  await addChain(page); const drawer = page.getByRole("dialog", { name: "Added to bag" }); await accessible(page); await fits(page);
  await drawer.getByRole("button", { name: "One more" }).click(); await expect(drawer).toContainText("₹1,800"); await drawer.getByRole("link", { name: "View bag" }).click(); await expect(drawer).toBeHidden(); await expect(page).toHaveURL(/\/bag$/);
  await expect(page.getByLabel("Order total")).toContainText("Delivery is ₹60. Add ₹200 more for free delivery.");
  await page.getByRole("button", { name: "Save Test chain for later" }).click(); await expect(page.getByText("Your bag is empty.")).toBeVisible(); await accessible(page);
  await page.reload(); await page.getByRole("button", { name: "Move Test chain to bag" }).click(); await expect(page.getByLabel("Order total")).toContainText("₹1,800"); await expect(page.getByText("Saved for later")).toHaveCount(0);
});

test("a PIN code shows the delivery dates, and is remembered at checkout", async ({ page }) => {
  await page.goto("/piece/test-chain"); const pin = page.getByLabel("Delivery to your PIN code"), check = page.getByRole("button", { name: "Check", exact: true });
  await pin.fill("12"); await check.click(); await expect(page.getByText("Enter a 6-digit PIN code.")).toBeVisible();
  await pin.fill("110001"); await check.click(); await expect(page.getByText("We do not deliver to 110001 yet.")).toBeVisible();
  await pin.fill("560001"); await check.click(); await expect(page.getByText(/Arrives between .* Cash on delivery is not available here/)).toBeVisible(); await accessible(page);
  await page.getByRole("button", { name: "Add to bag", exact: true }).click(); await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click(); await expect(page.getByRole("textbox", { name: "PIN code" })).toHaveValue("560001");
  await expect(page.getByRole("radio", { name: /^Cash on delivery/ })).toBeDisabled(); await page.getByRole("radio", { name: /^Express/ }).check(); await expect(page.getByLabel("Your order")).toContainText("₹1,050");
  await page.getByRole("textbox", { name: "PIN code" }).fill("110001"); await expect(page.getByText("We do not deliver to this PIN code yet.")).toBeVisible(); await expect(page.getByRole("button", { name: /^Pay ₹/ })).toBeDisabled();
});

test("cash on delivery with a coupon", async ({ page, request }) => {
  const before = await stock(request, "test-chain");
  await addChain(page); await page.getByRole("dialog").getByRole("button", { name: "One more" }).click(); await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click();
  const bill = page.getByLabel("Your order"); await page.getByLabel("Coupon code").fill("nope"); await page.getByRole("button", { name: "Apply" }).click(); await expect(page.getByText("This code is not available.")).toBeVisible();
  await page.getByRole("button", { name: "Remove coupon NOPE" }).click(); await page.getByLabel("Coupon code").fill("test10"); await page.getByLabel("Coupon code").press("Enter"); await expect(page.getByText("Enter your mobile number to use this code.")).toBeVisible();
  await page.getByRole("radio", { name: /^Cash on delivery/ }).check(); await page.getByRole("button", { name: "Place order" }).click(); await expect(page.getByLabel("Full name")).toBeFocused();
  await fill(page); await expect(bill).toContainText("−₹180"); await expect(bill).toContainText("₹1,720"); await expect(bill).toContainText("Arrives between"); await accessible(page); await fits(page);
  await page.getByRole("button", { name: "Place order" }).dblclick(); await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Order \d+$/);
  codOrder = Number((await page.getByRole("heading", { level: 1 }).textContent())!.slice(6));
  await expect(page.getByText("Thank you, Test Person.")).toBeVisible(); await expect(page.getByLabel("Your order")).toContainText("Pay on delivery₹1,720"); await accessible(page); await fits(page);
  expect(await stock(request, "test-chain")).toBe(before - 2); expect((await get(request, `store_orders?order_number=gt.${codOrder}&order_number=lt.900000&select=id`))).toEqual([]);
  const link = new URL(page.url()); await page.goto("/bag"); await expect(page.getByText("Your bag is empty.")).toBeVisible(); await expect(page.getByRole("link", { name: `Order ${codOrder}` })).toBeVisible();
  // Only the private link opens an order.
  for (const bad of ["", `?token=${key()}`]) expect((await page.goto(link.pathname + bad))!.status()).toBe(404);
  // The coupon is once per customer.
  const used = await (await request.post("/api/quote", { data: { items: [{ product_id: await idOf(request, "test-chain"), quantity: 2 }], coupon: "TEST10", phone: "+91 98765 43210" } })).json(); expect(used.coupon_error).toBe("You have already used this code.");
});

test("paying online: closing the window keeps the order, and paying again finishes it", async ({ page, request }) => {
  await razorpay(page, ["close", "forge", "pay"]); const before = await stock(request, "test-chain");
  await addChain(page); await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click(); await fill(page); await page.getByRole("button", { name: "Pay ₹960" }).click();
  await expect(page.getByText("This order is not paid yet.")).toBeVisible(); await accessible(page); expect(await stock(request, "test-chain")).toBe(before - 1);
  const link = page.url(); paidOrder = Number((await page.getByRole("heading", { level: 1 }).textContent())!.slice(6));
  // A made-up answer from the browser does not count as paid.
  await page.getByRole("button", { name: "Pay ₹960" }).click(); await expect(page.getByText("Your bank has not confirmed the payment yet.")).toBeVisible(); expect((await get(request, `store_orders?order_number=eq.${paidOrder}`))[0].payment_status).toBe("pending");
  await page.goto(link); await page.getByRole("button", { name: "Pay ₹960" }).click(); await expect(page.getByText("Thank you, Test Person.")).toBeVisible(); await expect(page.getByLabel("Your order")).toContainText("Paid₹960");
  expect(await stock(request, "test-chain")).toBe(before - 1); await expect(page.getByRole("link", { name: "Bag, 0 pieces" })).toBeVisible();
});

test("cancelling before paying gives the stock back", async ({ page, request }) => {
  await razorpay(page, ["close"]); const before = await stock(request, "test-chain");
  await addChain(page); await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click(); await fill(page); await page.getByRole("button", { name: "Pay ₹960" }).click();
  await page.getByRole("button", { name: "Cancel this order" }).click(); await expect(page.getByText("This order was cancelled and nothing was charged for it.")).toBeVisible(); expect(await stock(request, "test-chain")).toBe(before);
});

test("prices, quantities and samples cannot be tampered with", async ({ request }) => {
  const id = await idOf(request, "test-chain"), sample = await idOf(request, "lotus-pendant"), older = await idOf(request, "test-older"), items = [{ product_id: id, quantity: 1, price: 1, unit_price_paise: 1 }], before = await stock(request, "test-chain");
  const wrong = async (data: object, status: number, text: string) => { const r = await order(request, data); expect(r.status()).toBe(status); expect((await r.json()).error).toContain(text); };
  await wrong({ items, expected: 100 }, 409, "The total has changed"); await wrong({ items, expected: undefined }, 400, "could not be read");
  await wrong({ items: [{ product_id: id, quantity: 99 }], expected: 1 }, 400, "could not be read"); await wrong({ items: [{ product_id: id, quantity: -1 }], expected: 1 }, 400, "could not be read"); await wrong({ items: [], expected: 0 }, 400, "could not be read");
  await wrong({ items: [{ product_id: id, quantity: 6 }, { product_id: id, quantity: 6 }], expected: 1 }, 409, "up to 10");
  for (const p of [sample, older, key()]) await wrong({ items: [{ product_id: p, quantity: 1 }], expected: 0 }, 409, "no longer available");
  await wrong({ items: [{ product_id: await idOf(request, "test-cuff"), quantity: 1 }], expected: 0 }, 409, "needs a colour or size");
  await wrong({ items, expected: 96000, address: { ...address, pin: "110001" } }, 409, "do not deliver"); await wrong({ items, expected: 100000, payment_method: "cod", address: { ...address, pin: "560001" } }, 409, ""); await wrong({ items, expected: 96000, address: { ...address, phone: "123" } }, 400, "10-digit");
  expect(await stock(request, "test-chain")).toBe(before);
});

test("a discount that does not divide evenly still adds up, and cancelling returns exactly what was paid", async ({ page, request }) => {
  expect((await request.post(`${db}/rest/v1/promo_codes`, { headers, data: { code: "ODD", discount_type: "fixed", discount_value: 10001 } })).ok()).toBe(true);
  const [cuff] = await get(request, "product_variants?select=id,product_id,price_paise,products!inner(slug,price_paise)&products.slug=eq.test-cuff&stock_quantity=gt.0&is_active=eq.true&limit=1"), items = [{ product_id: await idOf(request, "test-chain"), quantity: 1 }, { product_id: cuff.product_id, variant_id: cuff.id, quantity: 1 }], other = { ...address, phone: "9000011111" };
  const q = await (await request.post("/api/quote", { data: { items, coupon: "ODD", pincode: "600017", phone: other.phone } })).json(); expect(q.discount_paise).toBe(10001);
  const made = await order(request, { items, coupon: "ODD", address: other, expected: q.total_paise }), o = await made.json(); expect(made.status()).toBe(200); await webhook(request, "payment.captured", captured(o.pay.order_id, q.total_paise));
  const lines = await get(request, `store_order_items?order_id=eq.${o.id}&order=net_paise`), net = lines.reduce((n: number, l: { net_paise: number }) => n + l.net_paise, 0); expect(lines).toHaveLength(2); expect(net).toBe(q.subtotal_paise - 10001);
  await signIn(page, "Orders"); const token = await page.evaluate(() => JSON.parse(localStorage.getItem("kurinji-admin")!).access_token), cancel = async (id: string) => expect((await request.post(`${db}/rest/v1/rpc/cancel_order_item`, { headers: { apikey: process.env.NEXT_PUBLIC_SHOP_DB_KEY!, authorization: `Bearer ${token}` }, data: { p_item: id, p_reason: "Test" } })).ok()).toBe(true);
  await cancel(lines[0].id); const refunds = () => get(request, `refunds?order_id=eq.${o.id}&order=created_at`); expect(await refunds()).toMatchObject([{ amount_paise: lines[0].net_paise }]);
  // The last one takes the delivery charge back with it.
  await cancel(lines[1].id); expect((await refunds()).reduce((n: number, r: { amount_paise: number }) => n + r.amount_paise, 0)).toBe(q.total_paise);
});

test("the same order sent twice is one order, and the last piece goes to one person", async ({ request }) => {
  const id = await idOf(request, "test-chain"), last = await idOf(request, "test-last"), before = await stock(request, "test-chain"), same = { key: key(), items: [{ product_id: id, quantity: 1 }], expected: 96000 };
  const twice = await Promise.all([order(request, same), order(request, same)]), ids = await Promise.all(twice.map(async (r) => (await r.json()).id)); expect(ids[0]).toBeTruthy(); expect(ids[1]).toBe(ids[0]); expect(await stock(request, "test-chain")).toBe(before - 1);
  const race = await Promise.all([1, 2, 3].map(() => order(request, { payment_method: "cod", items: [{ product_id: last, quantity: 1 }], expected: 60000 }))); expect(race.map((r) => r.status()).sort()).toEqual([200, 409, 409]); expect(await stock(request, "test-last")).toBe(0);
});

test("Razorpay's own messages: forged, wrong amount, repeated, failed, late and double payments", async ({ request }) => {
  const id = await idOf(request, "test-chain"), start = async (quantity = 1) => { const o = await (await order(request, { items: [{ product_id: id, quantity }], expected: quantity * 90000 + 6000 })).json(); return { id: o.id as string, ref: o.pay.order_id as string }; };
  const row = async (o: { id: string }) => (await get(request, `store_orders?id=eq.${o.id}`))[0], a = await start();
  expect((await webhook(request, "payment.captured", captured(a.ref, 96000), "wrong")).status()).toBe(400); expect((await webhook(request, "payment.captured", captured(a.ref, 100))).status()).toBe(200); expect((await row(a)).payment_status).toBe("pending");
  await webhook(request, "payment.failed", { payment: { entity: { id: "pay_no", order_id: a.ref, amount: 96000, currency: "INR", status: "failed", error_description: "Declined" } } }); expect(await row(a)).toMatchObject({ payment_status: "failed", stock_held: true });
  const pay = captured(a.ref, 96000); for (let i = 0; i < 2; i++) expect((await webhook(request, "payment.captured", pay)).status()).toBe(200);
  expect(await row(a)).toMatchObject({ payment_status: "paid", status: "confirmed" }); expect(await get(request, `payment_transactions?order_id=eq.${a.id}&kind=eq.captured`)).toHaveLength(1); expect(await get(request, `refunds?order_id=eq.${a.id}`)).toEqual([]);
  // A second payment for the same order has to go back.
  await webhook(request, "payment.captured", captured(a.ref, 96000)); expect(await get(request, `refunds?order_id=eq.${a.id}`)).toMatchObject([{ amount_paise: 96000, reason: "Paid twice", status: "pending" }]);
  // Too late, but the piece is still there: the order comes back to life.
  const past = new Date(Date.now() - 60000).toISOString(), left = await stock(request, "test-chain"), b = await start(); await patch(request, `store_orders?id=eq.${b.id}`, { hold_expires_at: past }); await request.post("/api/quote", { data: { items: [] } });
  expect(await row(b)).toMatchObject({ status: "cancelled", payment_status: "cancelled" }); expect(await stock(request, "test-chain")).toBe(left); await webhook(request, "payment.captured", captured(b.ref, 96000)); expect(await row(b)).toMatchObject({ status: "confirmed", payment_status: "paid" }); expect(await stock(request, "test-chain")).toBe(left - 1);
  // Too late and sold out: all the money is owed back, and stock never goes below zero.
  const c = await start(2); await patch(request, `store_orders?id=eq.${c.id}`, { hold_expires_at: past }); await request.post("/api/quote", { data: { items: [] } }); await patch(request, "products?slug=eq.test-chain", { stock_quantity: 1 }); await webhook(request, "payment.captured", captured(c.ref, 186000));
  expect(await get(request, `refunds?order_id=eq.${c.id}`)).toMatchObject([{ amount_paise: 186000, reason: "Paid after the pieces sold out" }]); expect(await stock(request, "test-chain")).toBe(1); await patch(request, "products?slug=eq.test-chain", { stock_quantity: 30 });
});

test("the owner packs, sends and delivers a cash order", async ({ page, request }) => {
  await signIn(page, "Orders"); const one = page.getByRole("listitem", { name: `Order ${codOrder}`, exact: true }); await expect(one).toContainText("Collect ₹1,720 on delivery"); await accessible(page); await fits(page);
  await one.getByRole("button", { name: "Mark as packed" }).click(); await one.getByLabel("Courier").fill("Test Courier"); await one.getByLabel("Tracking number").fill("TC12345"); await one.getByRole("button", { name: "Mark as sent" }).click(); await expect(page.locator(".adm-msg")).toHaveText(`Order ${codOrder} is on its way.`);
  await page.getByRole("button", { name: /^On the way/ }).click(); expect(decodeURIComponent((await one.getByRole("link", { name: /^Message the customer/ }).getAttribute("href"))!)).toContain("tracking number TC12345");
  const o = (await get(request, `store_orders?order_number=eq.${codOrder}`))[0], seen = await page.context().newPage(); await seen.goto(`/order/${o.id}?token=${o.access_token}`); await expect(seen.getByText("Sent with Test Courier, tracking number TC12345.")).toBeVisible();
  await one.getByLabel("Who received it?").fill("Asha"); await one.getByRole("button", { name: "Mark as delivered" }).click(); await expect(page.locator(".adm-msg")).toHaveText(`Order ${codOrder} is delivered.`);
  expect((await get(request, `store_orders?order_number=eq.${codOrder}`))[0]).toMatchObject({ status: "delivered", payment_status: "paid" });
});

test("the owner cancels a paid order and refunds it once", async ({ page, request }) => {
  const before = await stock(request, "test-chain"); page.on("dialog", (d) => d.accept()); await signIn(page, "Orders"); const one = page.getByRole("listitem", { name: `Order ${paidOrder}`, exact: true });
  await one.getByRole("button", { name: `Cancel order ${paidOrder}` }).click(); await expect(one).toContainText("Refund due: ₹960"); expect(await stock(request, "test-chain")).toBe(before + 1);
  const o = (await get(request, `store_orders?order_number=eq.${paidOrder}`))[0], [r] = await get(request, `refunds?order_id=eq.${o.id}`); expect((await request.post("/api/admin/refund", { data: { id: r.id } })).status()).toBe(403);
  await one.getByRole("button", { name: "Send the refund" }).click(); await expect(page.locator(".adm-msg")).toHaveText(`The refund for order ${paidOrder} is sent.`); expect((await get(request, `store_orders?order_number=eq.${paidOrder}`))[0].payment_status).toBe("refunded");
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem("kurinji-admin")!).access_token); expect((await request.post("/api/admin/refund", { headers: { authorization: `Bearer ${token}` }, data: { id: r.id } })).status()).toBe(409);
  await page.goto(`/order/${o.id}?token=${o.access_token}`); await expect(page.getByText("We sent back ₹960.")).toBeVisible();
});

test("the owner sets delivery, PIN codes and coupons, and the shop follows", async ({ page }) => {
  await signIn(page, "Delivery and payment"); const said = page.locator(".adm-msg"); await expect(page.getByLabel("Delivery charge in rupees")).toHaveValue("60"); await accessible(page); await fits(page);
  await page.getByLabel("Delivery charge in rupees").fill("abc"); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(said).toContainText("enter whole rupees");
  await page.getByLabel("Delivery charge in rupees").fill("75"); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(said).toHaveText("Saved.");
  await page.getByLabel("PIN code or its first digits").fill("110"); await page.getByLabel("Fewest days").fill("5"); await page.getByLabel("Most days").fill("8"); await page.getByRole("button", { name: "Add PIN codes" }).click(); await expect(said).toHaveText("PIN codes starting 110 are saved.");
  await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Coupons" }).click(); await accessible(page); await fits(page);
  await page.getByLabel("Code", { exact: true }).fill("diwali50"); await page.getByLabel("Kind of discount").selectOption("fixed"); await page.getByLabel("Rupees off").last().fill("50"); await page.getByRole("button", { name: "Add coupon" }).click(); await expect(said).toHaveText("DIWALI50 works now.");
  await addChain(page); await page.goto("/checkout"); await fill(page, "9123456789", "110001"); await page.getByLabel("Coupon code").fill("DIWALI50"); await page.getByRole("button", { name: "Apply" }).click(); await expect(page.getByRole("button", { name: "Pay ₹925" })).toBeEnabled();
});

test("paying by UPI QR code: nothing counts as paid until the owner finds the money", async ({ page, browser, request }) => {
  const save = page.getByRole("button", { name: "Save", exact: true }), said = page.locator(".adm-msg");
  // A wrong UPI ID would send money to a stranger, so it is checked and shown as a code to try.
  expect((await order(request, { items: [{ product_id: await idOf(request, "test-chain"), quantity: 1 }], payment_method: "upi", expected: 97500 })).status()).toBe(409);
  await signIn(page, "Delivery and payment"); await page.getByLabel("Accept payment by UPI QR code").check(); await save.click(); await expect(said).toContainText("Enter your UPI ID");
  await page.getByLabel("Your UPI ID").fill("not an id"); await save.click(); await expect(said).toContainText("That is not a UPI ID"); await page.getByLabel("Your UPI ID").fill("kurinji@okaxis"); await page.getByLabel("Name on that account").fill("Kurinji Test"); await save.click(); await expect(said).toContainText("Now scan the code");
  await expect(page.getByRole("img", { name: "QR code for kurinji@okaxis" })).toBeVisible(); await accessible(page); await fits(page);

  const buyer = await (await browser.newContext({ baseURL: "http://localhost:3000", viewport: { width: 390, height: 844 }, reducedMotion: "reduce", extraHTTPHeaders: { "x-forwarded-for": "10.9.0.1" } })).newPage(), before = await stock(request, "test-chain");
  const buy = async () => { await addChain(buyer); await buyer.goto("/checkout"); await fill(buyer); await buyer.getByRole("radio", { name: /^UPI QR code/ }).check(); await buyer.getByRole("button", { name: /^Continue to pay ₹/ }).click(); await expect(buyer.getByRole("heading", { level: 1 })).toHaveText(/^Order \d+$/); return (await buyer.getByRole("heading", { level: 1 }).textContent())!.slice(6); };
  const first = await buy(), row = async (n: string) => (await get(request, `store_orders?order_number=eq.${n}&select=id,access_token,status,payment_status,stock_held,hold_expires_at,upi_ref,total_paise`))[0], o = await row(first), total = `₹${(o.total_paise / 100).toLocaleString("en-IN")}`;
  await expect(buyer.getByRole("img", { name: `QR code to pay ${total} to Kurinji Test` })).toBeVisible(); expect(await buyer.getByRole("link", { name: "Open my UPI app" }).getAttribute("href")).toBe(`upi://pay?pa=kurinji@okaxis&pn=Kurinji%20Test&am=${(o.total_paise / 100).toFixed(2)}&cu=INR&tn=Order%20${first}`);
  await accessible(buyer); await fits(buyer); expect(await stock(request, "test-chain")).toBe(before - 1);
  const number = buyer.getByLabel("12-digit number of your payment"); await number.fill("T2312"); await buyer.getByRole("button", { name: "I have paid", exact: true }).click(); await expect(buyer.getByText("Enter all 12 digits.")).toBeVisible();
  await number.fill("4012 3456 7890"); await buyer.getByRole("button", { name: "I have paid", exact: true }).click(); await expect(buyer.getByText("We are checking your payment.")).toBeVisible(); await accessible(buyer); await fits(buyer);
  // Saying so does not make it paid, the order no longer runs out, and it cannot be let go by the customer.
  expect(await row(first)).toMatchObject({ status: "new", payment_status: "pending", stock_held: true, hold_expires_at: null, upi_ref: "401234567890" });
  expect((await request.post("/api/pay/release", { data: { id: o.id, token: o.access_token } })).status()).toBe(409);
  for (const fn of ["confirm_upi", "refuse_upi", "give_upi_ref"]) expect((await request.post(`${db}/rest/v1/rpc/${fn}`, { headers: { apikey: process.env.NEXT_PUBLIC_SHOP_DB_KEY ?? "" }, data: { p_order: o.id, ...(fn === "give_upi_ref" && { p_ref: "401234567890" }) } })).ok(), fn).toBe(false);

  const second = await buy(), p = await row(second), give = (reference: string) => request.post("/api/pay/upi", { headers: { "x-forwarded-for": "10.9.0.2" }, data: { id: p.id, token: p.access_token, reference } });
  expect((await (await give("401234567890")).json()).error).toContain("already used"); expect((await request.post("/api/pay/upi", { data: { id: p.id, token: key(), reference: "401234567891" } })).status()).toBe(404);
  // The time to pay ran out, but the customer had paid: the number still counts.
  await patch(request, `store_orders?id=eq.${p.id}`, { hold_expires_at: new Date(Date.now() - 1000).toISOString() }); await buyer.reload(); await expect(buyer.getByText("cancelled because it was not paid")).toBeVisible(); expect(await stock(request, "test-chain")).toBe(before - 1); await accessible(buyer);
  await buyer.getByText("I have paid for it").click(); await number.fill("401234567891"); await buyer.getByRole("button", { name: "Check my payment" }).click(); await expect(buyer.getByText("We are checking your payment.")).toBeVisible();

  page.on("dialog", (d) => d.accept()); await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Orders" }).click();
  await page.getByRole("button", { name: "UPI to check (2)" }).click(); const one = page.getByRole("listitem", { name: `Order ${first}` }), two = page.getByRole("listitem", { name: `Order ${second}` });
  await expect(one).toContainText("do not pack yet"); await expect(one.getByRole("button", { name: "Mark as packed" })).toHaveCount(0); await accessible(page); await fits(page);
  await one.getByRole("button", { name: "The money is here" }).click(); await expect(said).toHaveText(`Order ${first} is paid. Pack it next.`); expect(await row(first)).toMatchObject({ status: "confirmed", payment_status: "paid", stock_held: true });
  await two.getByRole("button", { name: "I cannot find it" }).click(); await expect(said).toContainText(`Order ${second} is cancelled.`); expect(await row(second)).toMatchObject({ status: "cancelled", payment_status: "cancelled", upi_ref: null });
  await buyer.reload(); await expect(buyer.getByText("We could not find your payment")).toBeVisible(); await number.fill("401234567892"); await buyer.getByRole("button", { name: "Check my payment" }).click(); await expect(buyer.getByText("We are checking your payment.")).toBeVisible();
  await page.reload(); await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Orders" }).click(); await two.getByRole("button", { name: "The money is here" }).click(); await expect(said).toHaveText(`Order ${second} is paid. Pack it next.`);
  expect(await row(second)).toMatchObject({ status: "confirmed", payment_status: "paid", stock_held: true }); expect(await stock(request, "test-chain")).toBe(before - 2); await buyer.reload(); await expect(buyer.getByText("Thank you, Test Person.")).toBeVisible();
  // Cancelling a paid one leaves a refund that is sent by hand.
  await page.getByRole("button", { name: /^All/ }).click(); await two.getByRole("button", { name: `Cancel order ${second}` }).click(); await expect(two).toContainText("Refund due"); await two.getByLabel("Reference of your UPI or bank transfer").fill("501234567890"); await two.getByRole("button", { name: "I have sent the refund" }).click(); await expect(two).toContainText("Refunded");
  await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Delivery and payment" }).click(); await page.getByLabel("Accept payment by UPI QR code").uncheck(); await save.click(); await expect(said).toHaveText("Saved."); await buyer.context().close();
});
