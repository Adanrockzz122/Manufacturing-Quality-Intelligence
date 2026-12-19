import { defineConfig, devices } from "@playwright/test";

// With MQI_URL set, the same tests run against a product that is already running.
const product = process.env.MQI_URL;
const local = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  // Each worker runs a whole browser. More than two only made a laptop with 16 GB time out.
  workers: 2,
  // Firefox needs longer than the usual 5 s for its first page on a busy computer.
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? "github" : "list",
  // Scans and screenshots must not catch a page half faded in. interaction.spec.ts covers motion.
  use: { baseURL: product ?? local, contextOptions: { reducedMotion: "reduce" } },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    // The engine behind Safari.
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  webServer: product
    ? undefined
    : { command: "pnpm build && pnpm preview", url: local, reuseExistingServer: false },
});
