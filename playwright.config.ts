import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Start with npm test, which runs tests/run.sh.
const browser = "/opt/pw-browsers/chromium";
export default defineConfig({
  testDir: "tests", fullyParallel: true, workers: 3, timeout: 30_000, reporter: "list",
  use: { baseURL: "http://localhost:3000", viewport: { width: 390, height: 844 }, reducedMotion: "reduce", launchOptions: existsSync(browser) ? { executablePath: browser } : {} } as object,
  // The admin tests change products, so they run after the shop tests.
  projects: [{ name: "lib", testMatch: "lib.spec.ts" }, { name: "shop", testMatch: "shop.spec.ts" }, { name: "admin", testMatch: "admin.spec.ts", dependencies: ["shop"], fullyParallel: false }],
});
