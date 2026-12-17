import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { CONSTANT, fakeApi, LINKED, NEW } from "./fake-api";

const WIDTHS = { phone: 375, tablet: 820, desktop: 1440 };

test.beforeEach(async ({ page }) => {
  await fakeApi(page);
  page.on("pageerror", (error) => {
    throw error;
  });
});

async function open(page: Page, address: string) {
  await page.goto(address);
  // Both screens end with a chart or table that only appears once everything has loaded.
  await expect(page.getByRole("img").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const theme of ["light", "dark"] as const) {
  for (const [size, width] of Object.entries(WIDTHS)) {
    test(`${theme}, ${size}: both screens are accessible and fit`, async ({
      page,
      browserName,
    }, info) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      for (const [name, address] of [
        ["overview", "/overview"],
        ["signals", "/signals"],
        ["signals-link", "/signals?measure=link"],
      ] as const) {
        await open(page, address);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, name).toBe(0);
        // The scan reads the page structure, which is the same everywhere, and is slow elsewhere.
        if (browserName !== "chromium") continue;
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
        await page.screenshot({
          path: info.outputPath(`${theme}-${size}-${name}.png`),
          fullPage: true,
        });
      }
    });
  }
}

test("from the overview to a signal that shifted, and back again by address", async ({ page }) => {
  await open(page, "/overview");
  await page.getByRole("combobox", { name: "Period" }).click();
  await page.getByRole("option", { name: /^Period 4/ }).click();
  await expect(page.getByRole("heading", { name: "What changed in period 4" })).toBeVisible();

  // Not simply the first table: until the shifts have loaded, that is a different one.
  const largest = page
    .locator("div")
    .filter({ has: page.getByText("Largest shifts") })
    .last();
  const first = largest.getByRole("link").first();
  const signal = (await first.textContent()) ?? "";
  await first.click();
  await expect(page.getByRole("heading", { level: 2, name: signal })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`signal=${signal}&period=4|period=4&signal=${signal}`));

  const strip = page.getByRole("slider", { name: "Shift of each signal in period 4" });
  await expect(strip).toHaveAttribute("aria-valuetext", new RegExp(`^${signal}, shifted`));
  await page.reload();
  await expect(strip).toHaveAttribute("aria-valuetext", new RegExp(`^${signal}, shifted`));
  await page.goBack();
  await expect(page.getByRole("heading", { name: "What changed in period 4" })).toBeVisible();
});

test("a click on a chart chooses that period", async ({ page }) => {
  await open(page, "/overview");
  const chart = page.getByRole("img", { name: /^Signals that shifted\./ });
  const box = await chart.boundingBox();
  if (!box) throw new Error("no chart");
  // The first column of this chart is period 2.
  await chart.click({ position: { x: 60, y: box.height / 2 } });
  await expect(page.getByRole("heading", { name: "What changed in period 2" })).toBeVisible();
});

test("the first period explains why nothing is compared", async ({ page }) => {
  await open(page, "/overview?period=1");
  await expect(page.getByText("Nothing came before this period")).toBeVisible();
  await page.getByRole("button", { name: "Go to period 2" }).click();
  await expect(page.getByText(/signals shifted$/)).toBeVisible();
});

test("a period or signal that does not exist falls back", async ({ page }) => {
  await open(page, "/overview?period=40&signal=S999");
  await expect(page.getByRole("heading", { name: "What changed in period 8" })).toBeVisible();
  await open(page, "/signals?signal=nonsense&period=40");
  await expect(page.getByRole("heading", { level: 2, name: "S060" })).toBeVisible();
});

test("differences never appear without saying that they did not last", async ({ page }) => {
  for (const address of [
    "/overview",
    "/signals",
    "/signals?measure=link",
    "/signals?only=linked",
  ]) {
    await open(page, address);
    await expect(
      page.getByText(/This did not last\. .* 0\.506 \(0\.441 to 0\.569\)/).first(),
    ).toBeVisible();
  }
});

test("a period says how many shifts were to be expected anyway", async ({ page }) => {
  await open(page, "/overview");
  await expect(page.getByText(/had 24 \(5 to 95\)\. This period stands out\./)).toBeVisible();
});

test("only clear differences are presented as differences", async ({ page }) => {
  await open(page, "/signals?measure=link&only=linked&sort=effect");
  const strip = page.getByRole("slider", { name: /^Difference between failed and passed/ });
  await expect(strip).toHaveAttribute(
    "aria-valuetext",
    `${LINKED}, higher in failed parts, AUC 0.612`,
  );
  await expect(page.getByText("1 of 590 signals")).toBeVisible();
  await strip.press("ArrowRight");
  await expect(strip).toHaveAttribute("aria-valuetext", /no clear difference/);
  await page.getByRole("radio", { name: "All", exact: true }).click();
  await expect(page.getByRole("cell", { name: /^unclear/ }).first()).toBeVisible();
});

test("signals with nothing to show say why", async ({ page }) => {
  await page.goto(`/signals?signal=${CONSTANT}`);
  await expect(page.getByText(`${CONSTANT} never changes`)).toBeVisible();
  await expect(page.getByText(/reads 100/)).toBeVisible();
  await open(page, `/signals?signal=${NEW}`);
  await expect(
    page.getByRole("slider", { name: "Shift of each signal in period 8" }),
  ).toHaveAttribute("aria-valuetext", `${NEW}, never measured before`);
});

test("extreme values are counted, and shown on request", async ({ page }) => {
  await open(page, "/signals");
  await expect(page.getByText("1 extreme value is off the charts")).toBeVisible();
  await page.getByRole("switch", { name: "Show every value" }).click();
  await expect(page.getByText(/off the charts/)).toBeHidden();
});

test("Ctrl+K opens any signal by number", async ({ page }) => {
  await open(page, "/overview");
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Signal name or number" }).fill("59");
  await expect(page.getByText("7 found")).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: "S159" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "S159" })).toBeInViewport();
});

test("a failed request says what the API said, and can be retried", async ({ page }) => {
  let broken = true;
  await page.route("**/api/overview", (route) =>
    broken
      ? route.fulfill({
          status: 503,
          json: { error: { code: "unavailable", message: "No results are loaded yet." } },
        })
      : route.fallback(),
  );
  await page.goto("/overview");
  await expect(page.getByRole("alert")).toContainText("No results are loaded yet.");
  broken = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "What changed in period 8" })).toBeVisible();
});

test("loading is announced, and does not last", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("**/api/overview", async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto("/overview");
  await expect(page.getByText("Loading the overview")).toBeAttached();
  answer();
  await expect(page.getByText("Loading the overview")).toBeHidden();
});
