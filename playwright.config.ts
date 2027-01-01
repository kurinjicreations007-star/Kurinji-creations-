import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Start with npm test, which runs tests/run.sh.
const browser = "/opt/pw-browsers/chromium";
export default defineConfig({
  testDir: "tests", fullyParallel: true, workers: 3, timeout: 30_000, reporter: "list",
  use: { baseURL: "http://localhost:3000", viewport: { width: 390, height: 844 }, reducedMotion: "reduce", launchOptions: existsSync(browser) ? { executablePath: browser } : {} } as object,
  // The admin tests change products, so they run after the shop tests. The order tests use products of their own.
  projects: [{ name: "lib", testMatch: "lib.spec.ts" }, { name: "shop", testMatch: "shop.spec.ts" }, { name: "orders", testMatch: "orders.spec.ts", dependencies: ["shop"], fullyParallel: false }, { name: "accounts", testMatch: "accounts.spec.ts", dependencies: ["orders"], fullyParallel: false }, { name: "admin", testMatch: "admin.spec.ts", dependencies: ["accounts"], fullyParallel: false }, { name: "manage", testMatch: "manage.spec.ts", dependencies: ["admin"], fullyParallel: false }, { name: "connect", testMatch: "connect.spec.ts", dependencies: ["manage"], fullyParallel: false }, { name: "care", testMatch: "care.spec.ts", dependencies: ["connect"], fullyParallel: false }],
});
