import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fakeApi } from "./fake-api";

const WIDTHS = { phone: 375, tablet: 820, desktop: 1440 };
const POLICY = "/simulator?parts=1000&rate=6.6&inspect=20&inspection=2&found=10&escaped=110";

test.beforeEach(async ({ page }) => {
  await fakeApi(page);
  page.on("pageerror", (error) => {
    throw error;
  });
});

async function open(page: Page, address: string) {
  await page.goto(address);
  await expect(page.getByRole("img").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const trust = (page: Page) =>
  page.getByRole("complementary", { name: "How far to trust these scores" });

for (const theme of ["light", "dark"] as const) {
  for (const [size, width] of Object.entries(WIDTHS)) {
    test(`${theme}, ${size}: model and simulator are accessible and fit`, async ({
      page,
      browserName,
    }, info) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      for (const [name, address] of [
        ["model", "/model"],
        ["simulator", POLICY],
      ] as const) {
        await open(page, address);
        await expect(trust(page)).toContainText("0.539 (0.425 to 0.650)");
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

test("the model page leads with what did not hold up, and keeps the limits", async ({ page }) => {
  await open(page, "/model");
  await expect(page.getByText(/On later production, that could not be shown again/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Limits" })).toBeVisible();
  await page.getByRole("button", { name: "Show table" }).first().click();
  await expect(page.getByRole("cell", { name: "0.533 (0.416 to 0.646)" })).toBeVisible();
  await page.getByRole("link", { name: "S060" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "S060" })).toBeVisible();
});

test("no amount is suggested, and a mistake is explained where it is made", async ({ page }) => {
  await page.goto("/simulator");
  await expect(page.getByText("Fill in every assumption to see a result")).toBeVisible();
  for (const box of await page.getByRole("textbox").all()) await expect(box).toHaveValue("");

  const parts = page.getByLabel("Parts made");
  await parts.fill("12.5");
  await expect(page.getByText("Use a whole number.")).toBeHidden();
  await parts.blur();
  await expect(page.getByText("Use a whole number.")).toBeVisible();
  await expect(parts).toHaveAccessibleDescription("Use a whole number.");
  await expect(page).not.toHaveURL(/parts=/);
});

test("typing a policy gives a labelled result that the address restores", async ({ page }) => {
  await page.goto("/simulator");
  for (const [label, value] of [
    ["Parts made", "1000"],
    ["Parts that fail", "6.6"],
    ["Parts inspected", "20"],
    ["Cost of one inspection", "2"],
    ["Cost of a failure found by inspection", "10"],
    ["Cost of a failure that escapes", "110"],
  ] as const)
    await page.getByLabel(label, { exact: true }).fill(value);
  await expect(page.getByText(/must reach at least 6.1% of the failures/)).toBeVisible();
  await expect(page.getByText("Simulated", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("920", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Parts that fail")).toHaveValue("6.6");
  await expect(page.getByText("920", { exact: true })).toBeVisible();
});

test("the Simulated label is inside the result, on screen and in print", async ({ page }) => {
  await open(page, POLICY);
  const box = page.locator(".border-dashed").filter({ hasText: "Saved by following the model" });
  await expect(box.getByText("Simulated", { exact: true })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(box.getByText("Simulated", { exact: true })).toBeVisible();
});

test("the explorer says which guess decides, and maps where each policy wins", async ({ page }) => {
  await open(page, POLICY);
  await expect(page.getByRole("heading", { name: "What decides it" })).toBeVisible();
  const explorer = page
    .locator(".border-dashed")
    .filter({ hasText: "Each guess moved on its own" });
  await expect(explorer.getByText("Simulated", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Map of costs" })).toBeVisible();
  await expect(page.getByText("(your figures)")).toBeAttached();
});

test("a scenario is saved, refused twice, opened, and deleted only after asking", async ({
  page,
}) => {
  await open(page, POLICY);
  const save = page.getByRole("button", { name: "Save scenario" });
  await expect(save).toBeDisabled();
  await page.getByLabel("Name").fill("Baseline");
  await save.click();
  const table = page.getByRole("region", { name: "Table of saved scenarios" });
  await expect(table.getByRole("cell", { name: "Baseline", exact: true })).toBeVisible();

  await page.getByLabel("Name").fill("Baseline");
  await save.click();
  await expect(page.getByText("A scenario named 'Baseline' already exists.")).toBeVisible();

  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByText("Fill in every assumption to see a result")).toBeVisible();
  await page.getByRole("button", { name: "Open Baseline" }).click();
  await expect(page.getByLabel("Parts that fail")).toHaveValue("6.6");

  await page.getByRole("button", { name: "Delete Baseline" }).click();
  const question = page.getByRole("alertdialog", { name: "Delete Baseline?" });
  await question.getByRole("button", { name: "Keep" }).click();
  await expect(table.getByRole("cell", { name: "Baseline", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete Baseline" }).click();
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
});
