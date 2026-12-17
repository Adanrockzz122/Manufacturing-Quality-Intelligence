import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fakeApi, UNSCORED } from "./fake-api";

const WIDTHS = { phone: 375, tablet: 820, desktop: 1440 };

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
    test(`${theme}, ${size}: queue and part are accessible and fit`, async ({
      page,
      browserName,
    }, info) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      for (const [name, address] of [
        ["queue", "/queue"],
        ["queue-results", "/queue?results=true"],
        ["part", "/queue/1200"],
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

test("from the overview to an explained part and back, with the place kept", async ({ page }) => {
  await page.goto("/overview");
  await page.getByRole("button", { name: "Experimental" }).click();
  await page.getByRole("link", { name: "Inspection queue" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 8")).toBeVisible();
  await page.getByRole("table").getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 1, name: /^Part \d+$/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /^What moved the score\./ })).toBeVisible();
  await page.getByRole("link", { name: "Back to the queue" }).click();
  await expect(page.getByText("Page 2 of 8")).toBeVisible();
});

test("the whole job can be done from the keyboard", async ({ page }) => {
  await open(page, "/queue");
  const links = page.getByRole("region", { name: "Table of ranked parts" }).getByRole("link");
  await expect(links.first()).toBeVisible();
  await page.keyboard.press("j");
  await expect(links.nth(0)).toBeFocused();
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await page.keyboard.press("k");
  await expect(links.nth(1)).toBeFocused();
  const part = await links.nth(1).textContent();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: `Part ${part ?? ""}` })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 1, name: "Inspection queue" })).toBeVisible();
});

test("Escape closes a dialog without leaving the part", async ({ page }) => {
  await open(page, "/queue/1200");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "Part 1200" })).toBeVisible();
});

test("results stay hidden until asked for, on both screens", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  await open(page, "/queue");
  await expect(page.getByText("Failures really found")).toBeHidden();
  await expect(page.getByRole("columnheader", { name: "Testing found" })).toBeHidden();
  await page.getByRole("table").getByRole("link").first().click();
  await expect(page.getByRole("button", { name: "Show what testing found" })).toBeVisible();
  await expect(page.getByText(/Testing found that it/)).toBeHidden();
  expect(asked.filter((url) => url.includes("show_results=true"))).toEqual([]);

  await page.getByRole("button", { name: "Show what testing found" }).click();
  await expect(page.getByText(/Testing found that it (passed|failed)/)).toBeVisible();
  await page.getByRole("link", { name: "Back to the queue" }).click();
  await expect(page.getByRole("columnheader", { name: "Testing found" })).toBeVisible();
});

test("capacity changes the figures and the export", async ({ page }) => {
  await open(page, "/queue");
  const exported = page.getByRole("link", { name: /^Export/ });
  await expect(exported).toHaveText("Export 78 parts (CSV)");
  await page.getByRole("slider", { name: "Share of parts inspected" }).press("ArrowLeft");
  await expect(exported).toHaveText("Export 58 parts (CSV)");
  await expect(exported).toHaveAttribute(
    "href",
    "/api/parts/export?inspected=58&show_results=false&scored_by=holdout",
  );
  await expect(page).toHaveURL(/inspect=15/);
});

test("a part without a score says why, and still shows its measurements", async ({ page }) => {
  await page.goto(`/queue/${UNSCORED}`);
  await expect(page.getByText("This part has no score")).toBeVisible();
  await expect(trust(page)).toBeVisible();
  await expect(
    page.getByRole("slider", { name: "Distance of each signal from usual" }),
  ).toBeVisible();
});

test("parts that do not exist are explained", async ({ page }) => {
  await page.goto("/queue/99999");
  await expect(page.getByRole("alert")).toContainText("There is no part 99999.");
  await page.goto("/queue/abc");
  await expect(page.getByRole("heading", { name: "There is no page here" })).toBeVisible();
});
