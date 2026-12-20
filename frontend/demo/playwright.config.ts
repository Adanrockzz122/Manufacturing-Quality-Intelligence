import { defineConfig, devices } from "@playwright/test";

// The built demo, here or at its public address. Start it with: pnpm demo:preview
const folder = "/Manufacturing-Quality-Intelligence/";
const site = process.env.DEMO_URL ?? `http://127.0.0.1:4174${folder}`;

export default defineConfig({
  testDir: ".",
  testMatch: "demo.spec.ts",
  outputDir: "../test-results",
  forbidOnly: Boolean(process.env.CI),
  // Each visitor's Python takes about 1 GB.
  workers: 1,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: site, contextOptions: { reducedMotion: "reduce" } },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  webServer: process.env.DEMO_URL
    ? undefined
    : { command: "pnpm demo:preview", cwd: "..", url: site, reuseExistingServer: false },
});
