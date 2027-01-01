import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });
const photo = "public/brand/logo-original.jpg";
const signIn = async (page: Page, who = "owner", password = "demo-password-1") => {
  await page.goto("/admin"); await page.getByLabel("Email").fill(`${who}@demo.test`); await page.getByLabel("Password").fill(password); await page.getByRole("button", { name: "Sign in" }).click();
};
const products = async (page: Page) => { await page.getByRole("button", { name: "Admin screens" }).click(); await page.getByRole("navigation", { name: "Manage" }).getByRole("button", { name: "Products" }).click(); };
const enter = async (page: Page) => { await signIn(page); await products(page); };
const row = (page: Page, name: string) => page.locator(".adm-list li").filter({ has: page.getByRole("heading", { name, exact: true }) });
const status = (page: Page) => page.locator(".adm-msg");

test("a wrong password and a customer account are both kept out", async ({ page, request }) => {
  await signIn(page, "owner", "wrong"); await expect(page.getByText("That email or password is not right.")).toBeVisible();
  await signIn(page, "shopper"); await expect(page.getByRole("heading", { name: "No admin access" })).toBeVisible(); await expect(page.locator(".adm-list")).toHaveCount(0);
  const shopper = await page.evaluate(() => JSON.parse(localStorage.getItem("kurinji-admin")!).access_token);
  expect((await request.post("/api/refresh")).status()).toBe(401);
  expect((await request.post("/api/refresh", { headers: { authorization: `Bearer ${shopper}` } })).status()).toBe(403);
});

test("a new price shows in the shop straight away", async ({ page }) => {
  await enter(page); const r = row(page, "Lotus studs");
  await r.getByLabel(/^Price of/).fill("abc"); await expect(r.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await r.getByLabel(/^Price of/).fill("1,350"); await r.getByRole("button", { name: "Save", exact: true }).click();
  await expect(status(page)).toHaveText("Lotus studs now costs ₹1,350.");
  for (const url of ["/", "/shop", "/piece/lotus-studs"]) { await page.goto(url); await expect(page.getByText("₹1,350").first()).toBeVisible(); }
});

test("sold out and hidden pieces cannot be ordered", async ({ page }) => {
  await page.goto("/piece/petal-anklet"); await page.getByRole("button", { name: "Add to bag", exact: true }).click(); await expect(page.getByRole("heading", { name: "Added to bag" })).toBeVisible();
  await enter(page); await row(page, "Petal anklet").getByLabel("Stock of Petal anklet").fill("0"); await row(page, "Petal anklet").getByRole("button", { name: "Save", exact: true }).click(); await expect(status(page)).toHaveText("Petal anklet is sold out.");
  await page.goto("/piece/petal-anklet"); await expect(page.getByRole("button", { name: "Add to bag", exact: true })).toHaveCount(0);
  await page.goto("/bag"); await expect(page.getByText("A piece in your bag can no longer be ordered")).toBeVisible();
  await page.goto("/admin"); await products(page); await row(page, "Petal anklet").getByLabel("In the shop").click(); await expect(status(page)).toHaveText("Petal anklet is hidden from the shop.");
  expect((await page.goto("/piece/petal-anklet"))!.status()).toBe(404);
});

test("a product from the earlier website can be switched on", async ({ page }) => {
  await enter(page); await page.getByLabel("Find a product").fill("older"); await expect(page.locator(".adm-list li")).toHaveCount(1); await row(page, "Test older ring").getByLabel("In the shop").click(); await expect(status(page)).toHaveText("Test older ring is in the shop.");
  expect((await page.goto("/piece/test-older"))!.status()).toBe(200); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test older ring"); await expect(page.locator(".thumbs")).toHaveCount(0);
});

test("a sample stays a sample until it is unticked, then becomes a product for sale", async ({ page }) => {
  await enter(page); await page.getByRole("button", { name: "Edit Infinity bracelet" }).click(); await page.getByLabel(/^This is only a sample/).uncheck(); await page.getByLabel("How many you have").fill("3"); await page.getByRole("button", { name: "Save product" }).click(); await expect(status(page)).toHaveText("Infinity bracelet is saved.");
  await page.goto("/piece/infinity-bracelet"); await expect(page.getByText("Only 3 left")).toBeVisible(); await expect(page.getByText("Sample catalogue")).toHaveCount(0);
});

test("add, edit, move and delete a product with photos", async ({ page }) => {
  await enter(page); await page.getByRole("button", { name: "Add a product" }).click();
  await page.getByRole("button", { name: "Add to the shop" }).click(); await expect(page.getByText("Enter the product name.")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Moon toe ring"); await page.getByLabel("Price in rupees").fill("450"); await page.getByLabel("Type", { exact: true }).selectOption({ label: "Rings" });
  await page.getByLabel("Photos").setInputFiles([photo, "public/brand/emblem.webp"]);
  await page.getByLabel("Details, one on each line").fill("First line\nSecond line"); await page.getByRole("button", { name: "Add a choice" }).click(); await page.getByRole("button", { name: "Add a choice" }).click();
  await page.getByLabel("Colour of choice 1").fill("Blue"); await page.getByLabel("Stock of choice 1").fill("4"); await page.getByLabel("Colour of choice 2").fill("blue"); await page.getByRole("button", { name: "Add to the shop" }).click(); await expect(page.getByText("Two choices are the same.")).toBeVisible();
  await page.getByLabel("Colour of choice 2").fill("Silver"); await page.getByLabel("Own price of choice 2").fill("500"); await page.getByLabel("Price before discount").fill("600"); await page.getByRole("checkbox", { name: "Gift" }).check();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.getByRole("button", { name: "Add to the shop" }).click(); await expect(status(page)).toHaveText("Moon toe ring is in the shop.");
  await expect(page.locator(".adm-list li").first()).toContainText("Moon toe ring");

  await page.goto("/piece/moon-toe-ring"); await expect(page.locator(".price-big").getByText("From ₹450")).toBeVisible(); await expect(page.getByRole("radio")).toHaveCount(2); await expect(page.getByText("Sample catalogue")).toHaveCount(0);
  await expect.poll(() => page.getByAltText("Moon toe ring", { exact: true }).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await page.goto("/"); await expect(page.getByRole("heading", { name: "Moon toe ring" })).toBeVisible();

  await page.goto("/admin"); await products(page); await page.getByRole("button", { name: "Edit Moon toe ring" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Moon ring"); await page.getByLabel("Stock of choice 1").fill("9"); await page.getByRole("button", { name: "Remove choice 2" }).click(); await page.getByRole("button", { name: "Remove photo 2" }).click(); await page.getByRole("button", { name: "Save product" }).click();
  await expect(status(page)).toHaveText("Moon ring is saved."); await expect(row(page, "Moon ring")).toContainText("Stock 9 in 1 choice"); await page.getByRole("button", { name: "Show Lotus jhumkas first" }).click(); await expect(status(page)).toContainText("Lotus jhumkas is now first");
  await page.goto("/piece/moon-toe-ring"); await expect(page.getByRole("heading", { name: "Moon ring", level: 1 })).toBeVisible(); await expect(page.locator(".thumbs")).toHaveCount(0); await expect(page.getByRole("radio")).toHaveCount(1);

  await page.goto("/admin"); await products(page); page.on("dialog", (d) => d.accept()); await page.getByRole("button", { name: "Delete Moon ring" }).click(); await expect(status(page)).toHaveText("Moon ring is deleted.");
  expect((await page.goto("/piece/moon-toe-ring"))!.status()).toBe(404);
});

test("the product list is accessible and fits the screen, and signing out closes it", async ({ page }) => {
  await enter(page); await expect(page.locator(".adm-list li").first()).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => [v.id, v.nodes[0].html])).toEqual([]);
  for (const width of [320, 390, 768, 1024, 1120, 1440]) { await page.setViewportSize({ width, height: 850 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0); }
  await page.getByRole("button", { name: "Sign out" }).click(); await expect(page.getByRole("heading", { name: "Admin sign-in" })).toBeVisible();
});
