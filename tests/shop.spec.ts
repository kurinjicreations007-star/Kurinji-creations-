import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { rupees, shop } from "../src/data/shop";
import { existsSync } from "node:fs";
import pieces from "./pieces.json";

const pages = ["/", "/shop", "/shop?type=rings&sort=low", "/piece/twin-strand-ring", "/bag", "/checkout", "/saved", "/made-to-order", "/help", "/admin", "/piece/nothing-here"];
const ring = pieces.find((p) => p.slug === "twin-strand-ring")!;
const addRing = async (page: Page, size = "14") => { await page.goto("/piece/twin-strand-ring"); await page.getByRole("radio", { name: size }).check(); await page.getByRole("button", { name: "Add to bag" }).click(); await expect(page.getByText("Added to bag.")).toBeVisible(); };
/** wa.me is never contacted: the address is read and the request is stopped. */
const catchWhatsapp = async (page: Page) => { await page.context().route("https://wa.me/**", (r) => r.fulfill({ body: "stopped" })); return page.context().waitForEvent("request", (r) => r.url().startsWith("https://wa.me/")).then((r) => new URL(r.url())); };

test("the sample pictures exist", () => { for (const i of pieces.flatMap((p) => p.images)) expect(existsSync(`public${i.src}`), i.src).toBe(true); });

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
  await page.getByRole("button", { name: "Add to bag" }).click();
  await expect(page.getByText("Choose a ring size first.")).toBeVisible();
  await addRing(page); await page.getByRole("link", { name: "View bag" }).click();
  await page.getByRole("button", { name: "One more" }).click();
  await expect(page.getByLabel("Order total")).toContainText(rupees(ring.price * 2));
  await page.reload(); await expect(page.getByText("Ring size (Indian): 14")).toBeVisible();
  await page.getByRole("link", { name: "Enter delivery address" }).click();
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
  await expect(page.locator(".lines li")).toHaveCount(2); await expect(page.getByRole("link", { name: "Bag, 3 pieces" })).toBeVisible();
  await page.getByRole("button", { name: /^Remove/ }).first().click(); await expect(page.locator(".lines li")).toHaveCount(1);
});

test("a changed or broken bag in the browser cannot change prices or crash the page", async ({ page }) => {
  await page.goto("/"); await page.evaluate(() => localStorage.setItem("kurinji-v1", JSON.stringify({ bag: [{ slug: "twin-strand-ring", option: "14", qty: 9999, price: 1 }, { slug: "gone", qty: 1 }, { slug: "twin-strand-ring", option: "99", qty: 1 }, null], saved: ["gone", 5] })));
  await page.goto("/bag"); await expect(page.locator(".lines li")).toHaveCount(1); await expect(page.getByLabel("Order total")).toContainText(rupees(ring.price * 10));
  await expect(page.getByText("2 pieces in your bag can no longer be ordered")).toBeVisible(); await page.getByRole("button", { name: "OK" }).click(); await expect(page.getByText("can no longer be ordered")).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("kurinji-v1", "{broken")); await page.reload(); await expect(page.getByText("Your bag is empty.")).toBeVisible();
});

test("shop filters, sorts and saves", async ({ page }) => {
  await page.goto("/shop"); await page.getByRole("navigation", { name: "Type of piece" }).getByRole("link", { name: "Rings", exact: true }).click();
  await expect(page.locator(".card")).toHaveCount(pieces.filter((p) => p.category === "rings").length);
  await page.getByLabel("Sort by").selectOption("low"); await expect(page).toHaveURL(/type=rings&sort=low/);
  await expect(page.locator(".card h3").first()).toHaveText("Twin strand ring");
  await page.getByRole("button", { name: "Save Twin strand ring" }).click(); await page.goto("/saved"); await expect(page.locator(".card")).toHaveCount(1);
});

test("a made-to-order request opens WhatsApp", async ({ page }) => {
  await page.goto("/made-to-order"); await page.getByRole("button", { name: /Write my request/ }).click(); await expect(page.getByText("Describe the piece in a few words.")).toBeVisible();
  await page.getByLabel("Your idea").fill("Lotus set for a wedding"); const wa = catchWhatsapp(page); await page.getByRole("button", { name: /Write my request/ }).click();
  expect((await wa).searchParams.get("text")).toContain("Idea: Lotus set for a wedding");
});
