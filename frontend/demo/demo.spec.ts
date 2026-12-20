import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** The public demo as a visitor meets it: plain files, and Python in the browser. */

const STARTING = 150_000;
let complaints: string[] = [];
let elsewhere: string[] = [];
let python: string[] = [];

test.beforeEach(({ page, baseURL }) => {
  complaints = [];
  elsewhere = [];
  python = [];
  page.on("console", (message) => {
    // Firefox reports a font that was still on its way when the test opened the next page.
    const left = message.text().includes("downloadable font: download failed");
    if (message.type() === "error" && !left) complaints.push(message.text());
  });
  page.on("pageerror", (error) => complaints.push(String(error)));
  page.on("request", (request) => {
    const { origin, pathname } = new URL(request.url());
    if (request.url().startsWith("http") && origin !== new URL(baseURL ?? "").origin)
      elsewhere.push(request.url());
    if (pathname.includes("/pyodide/")) python.push(pathname);
  });
  // A preview server answers with a page where a file is missing. The public one says 404.
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    const type = response.headers()["content-type"] ?? "";
    if (/\.\w+$/.test(pathname) && type.startsWith("text/html"))
      complaints.push(`${pathname} is missing`);
  });
});
test.afterEach(() => {
  expect(complaints).toEqual([]);
  // Nothing about a visitor goes to anyone but the host.
  expect(elsewhere).toEqual([]);
});

const started = (page: Page) =>
  expect(page.getByText(/Fetching Python|product's own code|Working it out/)).toBeHidden({
    timeout: STARTING,
  });

test("every screen opens from files, without starting Python", async ({ page }) => {
  const routes = await readFile("src/app/router.tsx", "utf8");
  const screens = [...routes.matchAll(/path: "\/([^"$]*)"/g)].map((match) => match[1] ?? "");
  expect(screens.length).toBeGreaterThan(40);
  const more = ["parts/1398", "queue/1398", "changes/1", "report/7", "signals?signal=S206"];
  const filled = "simulator?parts=1000&rate=6.6&inspect=20&inspection=2&found=10&escaped=110";
  for (const address of [...screens, ...more, filled]) {
    const answer = await page.goto(address);
    expect(answer?.status(), address).toBe(200);
    await expect(page.locator("h1").first(), address).toBeVisible();
    await page.waitForLoadState("networkidle");
    if (address !== "gallery")
      await expect(page.getByText(/could not (be )?load/i), address).toHaveCount(0);
  }
  expect(python).toEqual([]);
});

test("the published figures are shown, with their credit and limits", async ({ page }) => {
  await page.goto("overview?period=7");
  await expect(page.getByText(/1,567 parts tested .* of which 104 failed/)).toBeVisible();
  await expect(page.getByText("206 of 590 signals shifted")).toBeVisible();
  await expect(page.getByText(/This did not last/).first()).toBeVisible();
  await expect(page.getByText(/Online demo\. It runs in your browser/)).toBeVisible();
  await page.getByRole("button", { name: "About the data" }).click();
  await expect(page.getByRole("link", { name: "CC BY 4.0" })).toBeVisible();
  await page.goto("model");
  await expect(page.getByText(/0\.539/).first()).toBeVisible();
});

test("the page has its icon and its preview picture", async ({ page, request, baseURL }) => {
  await page.goto("overview");
  const icon = await page.locator("link[rel=icon]").getAttribute("href");
  const picture = await page.locator("meta[property='og:image']").getAttribute("content");
  for (const address of [icon, new URL(picture ?? "").pathname]) {
    const answer = await request.get(new URL(address ?? "", baseURL).href);
    expect(answer.headers()["content-type"], address ?? "").toMatch(/^image\//);
  }
});

test("links and search stay inside the folder of the site", async ({ page, baseURL }) => {
  await page.goto("overview");
  await page.getByRole("link", { name: "Around 4 Sept" }).first().click();
  await expect(page).toHaveURL(`${baseURL ?? ""}changes/2`);
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("S060");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${baseURL ?? ""}signals\\?signal=S060`));
  // The address changes before the page does, and a reload in between interrupts it.
  await expect(page.getByRole("heading", { name: "S060" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "S060" })).toBeVisible();
});

test("a question without a file is worked out by Python, and a note is kept", async ({ page }) => {
  await page.goto("charts?signal=S007");
  await expect(page.getByText(/Fetching Python for your browser/)).toBeVisible();
  await expect(page.getByRole("img", { name: /S007/ }).first()).toBeVisible({ timeout: STARTING });
  await started(page);

  await page.goto("signals?signal=S060");
  await page.getByRole("button", { name: "Write a note" }).click();
  await page.getByLabel("In a few words").fill("Seen by a visitor");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Seen by a visitor")).toBeVisible({ timeout: STARTING });
  // Long enough for the browser to have written it down.
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.getByText("Seen by a visitor")).toBeVisible({ timeout: STARTING });
});

test("the virtual factory runs, and the queue can be exported", async ({ page }) => {
  await page.goto("factory");
  await page.getByRole("button", { name: "Run the factory" }).click();
  await page
    .getByRole("link", { name: /its monitoring/ })
    .first()
    .click({ timeout: STARTING });
  await expect(page.getByRole("img", { name: /Signals that shifted, by period/ })).toBeVisible({
    timeout: STARTING,
  });
  await page.getByRole("button", { name: "Experimental" }).click();
  await page.getByRole("link", { name: "Inspection queue" }).click();
  const file = page.waitForEvent("download", { timeout: STARTING });
  await page.getByRole("button", { name: /Export \d+ parts/ }).click();
  const text = await readFile(await (await file).path(), "utf8");
  expect(text).toMatch(/^# McCann.*CC BY 4\.0/);
});

test("it is accessible and fits a phone", async ({ page }, { project }) => {
  test.skip(project.name !== "chromium", "The scan reads the structure, which is the same.");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("overview");
  await expect(page.getByText("206 of 590").or(page.getByText("264 of 590"))).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
});
