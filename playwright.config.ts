import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Runs against the production build: npm run build && npm test
const browser = "/opt/pw-browsers/chromium";
export default defineConfig({
  testDir: "tests", fullyParallel: true, workers: 3, timeout: 30_000, reporter: "list",
  use: { baseURL: "http://localhost:3000", viewport: { width: 390, height: 844 }, reducedMotion: "reduce", launchOptions: existsSync(browser) ? { executablePath: browser } : {} } as object,
  webServer: { command: "npx next start -p 3000", url: "http://localhost:3000", reuseExistingServer: true },
});
