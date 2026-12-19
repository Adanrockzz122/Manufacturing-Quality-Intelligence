import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fakeApi } from "./fake-api";

const POLICY = "/simulator?parts=1000&rate=6.6&inspect=20&inspection=2&found=10&escaped=110";

test.beforeEach(async ({ page }) => {
  await fakeApi(page);
  page.on("pageerror", (error) => {
    throw error;
  });
});

const scans = async (page: Page, browserName: string) => {
  if (browserName !== "chromium") return;
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
};

test("a list opens again where it was left, on the row that was opened", async ({ page }) => {
  await page.goto("/queue");
  const row = page.getByRole("region", { name: "Table of ranked parts" }).getByRole("link").nth(30);
  await row.focus();
  await row.scrollIntoViewIfNeeded();
  const left = await page.evaluate(() => scrollY);
  expect(left).toBeGreaterThan(500);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: /^Part / })).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);

  await page.getByRole("link", { name: "Back to the queue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Inspection queue" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(left - 40);
  await expect(row).toBeFocused();

  // Going somewhere by the menu still starts at the top.
  await page.getByRole("link", { name: "Model", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Model" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test("every page has its own title, and a new one is announced", async ({ page }) => {
  await page.goto("/overview");
  await expect(page).toHaveTitle("Overview · Manufacturing Quality Intelligence");
  await page.getByRole("link", { name: "Drift map" }).click();
  await expect(page).toHaveTitle("Drift map · Manufacturing Quality Intelligence");
  await expect(page.locator("[aria-live=polite]")).toHaveText(/^Drift map/);
});

test("late answers do not move what is about to be pressed", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("**/api/simulate/explore", async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto(POLICY);
  const save = page.getByRole("button", { name: "Save scenario" });
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
  const before = await save.boundingBox();
  answer();
  await expect(page.getByRole("heading", { name: "Each guess moved on its own" })).toBeVisible();
  const after = await save.boundingBox();
  expect(Math.abs((after?.y ?? 0) - (before?.y ?? 1000))).toBeLessThan(2);
});

test("leaving a case with unsaved work asks first", async ({ page, browserName }) => {
  await page.goto("/changes/1");
  await page.getByRole("button", { name: "Open a case" }).click();
  const decision = page.getByLabel("What was decided, and why");
  await decision.fill("We do not know");
  await page.getByRole("link", { name: "Back to the cases" }).click();
  const question = page.getByRole("alertdialog", { name: "Leave without saving?" });
  await expect(question).toBeVisible();
  await scans(page, browserName);
  await question.getByRole("button", { name: "Stay" }).click();
  await expect(decision).toHaveValue("We do not know");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Case saved")).toBeVisible();
  await page.getByRole("link", { name: "Back to the cases" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cases" })).toBeVisible();
  await expect(question).toBeHidden();
});

test("Escape while writing a note keeps the note", async ({ page }) => {
  await page.goto("/queue/1200");
  await page.getByRole("button", { name: "Write a note" }).click();
  const words = page.getByLabel("In a few words");
  await words.fill("Looks odd");
  await words.press("Escape");
  await expect(words).toHaveValue("Looks odd");
  await expect(page.getByRole("heading", { level: 1, name: "Part 1200" })).toBeVisible();
});

test("a saved workspace is deleted only after asking", async ({ page }) => {
  await page.goto("/drift");
  await page.getByRole("button", { name: "Save this view" }).click();
  await page.getByLabel("Name of the workspace").fill("Monday review");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("View saved")).toBeVisible();
  await page.goto("/saved");
  const remove = page.getByRole("button", { name: "Delete Monday review" });
  await remove.click();
  const question = page.getByRole("alertdialog", { name: "Delete Monday review?" });
  // The safe answer has the focus, so a hasty Enter deletes nothing.
  await expect(question.getByRole("button", { name: "Keep" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question).toBeHidden();
  await expect(remove).toBeFocused();
  await remove.click();
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
});

test("a button that cannot act says what it needs", async ({ page, browserName }) => {
  await page.goto("/experiments");
  const plan = page.getByRole("button", { name: "Plan the runs" });
  const factors = page.getByLabel(/^One factor on each line/);
  await factors.fill("Temperature 180 220");
  await expect(plan).toBeDisabled();
  await expect(plan).toHaveAccessibleDescription("Name at least two factors.");
  await factors.fill("Temperature 180 220\nPressure 4");
  await factors.blur();
  await expect(page.getByText(/^Line 2 needs a name and two numbers/)).toBeVisible();
  await expect(factors).toHaveAttribute("aria-invalid", "true");
  await scans(page, browserName);
  await factors.fill("Temperature 180 220\nPressure 4 6");
  await expect(plan).toBeEnabled();
});

test("a failed run of the experiment loop can be tried again", async ({ page }) => {
  await page.route("**/api/loop/trial", (route) =>
    route.fulfill({
      status: 503,
      json: { error: { code: "unavailable", message: "Busy with another run." } },
    }),
  );
  await page.goto("/loop");
  const approve = page.getByRole("button", { name: "Approve run 1" });
  await approve.click();
  await expect(page.getByRole("alert").filter({ hasText: "Busy with another run." })).toBeVisible();
  await expect(approve).toBeEnabled();
});

test("a part the queue declines says so on its own page", async ({ page }) => {
  await page.goto("/queue");
  await page.getByRole("row").filter({ hasText: "Not scored" }).first().getByRole("link").click();
  await expect(page.getByText("The queue gives this part no score.")).toBeVisible();
});

test("search starts with where someone was", async ({ page, browserName }) => {
  await page.goto("/parts/12");
  await expect(page.getByRole("heading", { level: 1, name: "Part 12" })).toBeVisible();
  await page.getByRole("link", { name: "Drift map" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Drift map" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("option", { name: "Part 12" })).toBeVisible();
  await scans(page, browserName);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Part 12" })).toBeVisible();
});

test("a table wider than a phone scrolls inside its own space", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/parts");
  const table = page.getByRole("region", { name: "Parts", exact: true });
  await expect(table).toHaveAttribute("tabindex", "0");
  await expect(table).toHaveClass(/more-right/);
  await table.evaluate((box) => {
    box.scrollLeft = box.scrollWidth;
  });
  await expect(table).not.toHaveClass(/more-right/);
  await expect(table).toHaveClass(/more-left/);
});

for (const [reducedMotion, longest] of [
  ["no-preference", 200],
  ["reduce", 1],
] as const)
  test(`motion is short, and gone when asked for less: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/overview");
    const length = await page
      .locator("main > div")
      .first()
      .evaluate((element) => 1000 * parseFloat(getComputedStyle(element).animationDuration));
    expect(length).toBeGreaterThan(0);
    expect(length).toBeLessThanOrEqual(longest);
  });
