import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fakeApi } from "./fake-api";

const WIDTHS = { phone: 375, tablet: 820, desktop: 1440 };
const READY = { status: "ready" };

test.beforeEach(async ({ page }) => {
  await fakeApi(page);
  page.on("pageerror", (error) => {
    throw error;
  });
});

async function open(page: Page, address = "/gallery") {
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const theme of ["light", "dark"] as const) {
  for (const [size, width] of Object.entries(WIDTHS)) {
    test(`${theme}, ${size}: accessible, and nothing overflows`, async ({
      page,
      browserName,
    }, info) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      for (const view of ["process", "part"]) {
        await open(page, `/gallery?view=${view}`);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
        // The scan reads the page structure, which is the same everywhere, and is slow elsewhere.
        if (browserName !== "chromium") continue;
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
        await page.screenshot({
          path: info.outputPath(`${theme}-${size}-${view}.png`),
          fullPage: true,
        });
      }
    });
  }
}

test("the strip works from the keyboard, and the address restores the view", async ({ page }) => {
  await open(page);
  const strip = page.getByRole("slider", { name: "Shift of each signal in the latest period" });
  await strip.focus();
  await page.keyboard.press("End");
  await expect(strip).toHaveAttribute("aria-valuetext", /^S590, shift of/);
  await page.getByLabel("Find a signal").fill("S59");
  await expect(page.getByText("1 of 590 signals")).toBeVisible();
  await page.reload();
  await expect(strip).toHaveAttribute("aria-valuetext", /^S590/);
  await expect(page.getByText("1 of 590 signals")).toBeVisible();
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`drawn colours match the design tokens, motion: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion });
    await open(page);
    const bars = page.getByRole("img", { name: /^Signals that shifted\./ }).locator("path");
    await expect
      .poll(() => bars.evaluateAll((paths) => paths.map((path) => getComputedStyle(path).fill)))
      .toContain("rgb(150, 64, 26)");
    const drawn = await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const found = new Set<string>();
      for (let i = 0; i < data.length; i += 4)
        if (data[i + 3] === 255) found.add([data[i], data[i + 1], data[i + 2]].join(" "));
      return [...found].sort();
    });
    const tokens = ["179 188 184", "229 181 103", "201 121 43", "150 64 26", "94 31 18"];
    expect(drawn).toEqual([...tokens, "217 222 218"].sort());
  });
}

test("a click selects the tick under the pointer", async ({ page }) => {
  await open(page);
  const strip = page.getByRole("slider", { name: "Shift of each signal in the latest period" });
  await strip.click({ position: { x: 1, y: 20 } });
  await expect(strip).toHaveAttribute("aria-valuetext", /^S001/);
});

test("filters that match nothing offer a way back", async ({ page }) => {
  await open(page, "/gallery?find=zzz");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByText("590 of 590 signals")).toBeVisible();
});

test("a chart can be read as a table", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("img", { name: /^Failure rate by period\./ })).toBeVisible();
  await page.getByRole("button", { name: "Show table" }).first().click();
  await expect(page.getByRole("cell", { name: "9.2% to 18.7%" })).toBeVisible();
});

test("the theme choice survives a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page);
  await page.getByLabel("Theme").selectOption("dark");
  await page.reload();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(16, 22, 21)");
});

test("the data is credited, and the panel returns focus", async ({ page }) => {
  await open(page);
  const trigger = page.getByRole("button", { name: "About the data" });
  await trigger.click();
  const about = page.getByRole("dialog", { name: "About the data" });
  await expect(about).toContainText("It is not aerospace data.");
  await expect(about.getByRole("link", { name: "CC BY 4.0" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("a phone reaches every screen from its menu", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Experimental" }).click();
  await page.getByRole("link", { name: "Inspection queue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Inspection queue" })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("the shell says when results are unavailable, and recovers", async ({ page }) => {
  let up = false;
  await page.route("**/api/ready", (route) =>
    up ? route.fulfill({ json: READY }) : route.fulfill({ status: 503, json: {} }),
  );
  await open(page, "/");
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByText("Results unavailable.")).toBeVisible();
  up = true;
  await page.getByRole("banner").getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Results available")).toBeVisible();
});

test("an unknown address leads back", async ({ page }) => {
  await open(page, "/nowhere");
  await page.getByRole("link", { name: "Go to the overview" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
});
