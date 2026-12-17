import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** The finished product with the real SECOM results, and nothing replaced. Start it as described in
 * docs/RUNBOOK.md, then set MQI_URL to its address. The figures are the published ones. */

test.skip(!process.env.MQI_URL, "needs the running product: set MQI_URL");

let complaints: string[] = [];
test.beforeEach(({ page }) => {
  complaints = [];
  page.on("console", (message) => {
    // Includes anything the content security policy blocked.
    if (message.type() === "error") complaints.push(message.text());
  });
  page.on("pageerror", (error) => complaints.push(String(error)));
});
test.afterEach(() => {
  expect(complaints).toEqual([]);
});

/** In one engine only: the scan reads the page structure, which is the same everywhere. */
const accessible = async (page: Page) => {
  if (test.info().project.name !== "chromium") return;
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
};

test("overview", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/1,567 parts tested .* of which 104 failed/)).toBeVisible();
  await expect(page.getByText("264 of 590 signals shifted")).toBeVisible();
  await expect(page.getByText(/14 of 590 signals differed/)).toBeVisible();
  await expect(page.getByText(/This did not last\. .* 0\.506 \(0\.440 to 0\.576\)/)).toBeVisible();
  await expect(page.getByText(/had 24 \(5 to 95\)\. This period stands out\./)).toBeVisible();
  await expect(page.getByText("Results available")).toBeVisible();
  await accessible(page);
});

test("signals", async ({ page }) => {
  await page.goto("/signals?signal=S060&measure=link");
  await expect(page.getByText(/Higher in failed parts, AUC 0.605/)).toBeVisible();
  await expect(page.getByRole("img", { name: /^Every part over time\./ })).toBeVisible();
  await accessible(page);
});

test("inspection queue, a part, and the export", async ({ page }) => {
  await page.goto("/queue");
  await expect(page.getByText("ROC-AUC on later production: 0.539 (0.425 to 0.650)")).toBeVisible();
  const saved = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export 78 parts (CSV)" }).click();
  const file = await readFile(await (await saved).path(), "utf8");
  expect(file).toMatch(/^# McCann.*CC BY 4\.0/);
  expect(file.trim().split("\n")).toHaveLength(3 + 78);
  await accessible(page);

  await page.getByRole("link", { name: "1398", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Part 1398" })).toBeVisible();
  await expect(page.getByText("22.6%")).toBeVisible();
  await accessible(page);
});

test("model", async ({ page }) => {
  await page.goto("/model");
  await expect(page.getByText(/On later production, that could not be shown again/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "0.613 (0.480 to 0.748)" })).toBeVisible();
  // Development results of the calibrated model, which is the one the holdout scored.
  await page.getByRole("button", { name: "Show table" }).first().click();
  await expect(page.getByRole("cell", { name: "0.644 (0.581 to 0.708)" })).toBeVisible();
  await accessible(page);
});

test("policy simulator, saved for real and removed again", async ({ page }) => {
  await page.goto("/simulator?parts=1000&rate=6.6&inspect=20&inspection=2&found=10&escaped=110");
  await expect(page.getByText("(−136 to 1,721)")).toBeVisible();
  await expect(page.getByText("920", { exact: true })).toBeVisible();
  const name = `Browser test ${Date.now()}`;
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Save scenario" }).click();
  // Reloading before the answer would cancel the request.
  await expect(page.getByRole("button", { name: `Delete ${name}` })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: `Delete ${name}` }).click();
  await page
    .getByRole("region", { name: "Table of saved scenarios" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText(name)).toBeHidden();
  await accessible(page);
});

test("no page can be framed, and other names for this computer are refused", async ({
  request,
}) => {
  const page = await request.get("/signals");
  expect(page.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  const other = await request.get("/api/ready", { headers: { host: "evil.example" } });
  expect(other.status()).toBe(400);
});
