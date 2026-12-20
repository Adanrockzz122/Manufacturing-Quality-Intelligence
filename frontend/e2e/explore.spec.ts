import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { fakeApi } from "./fake-api";

test.beforeEach(async ({ page }) => {
  await fakeApi(page);
  page.on("pageerror", (error) => {
    throw error;
  });
});

const SCREENS = [
  "drift",
  "parts",
  "data",
  "report/5",
  "glossary",
  "parts/12",
  "changes",
  "changes/1",
  "charts",
  "compare",
  "time",
  "alerts",
  "whole",
  "evidence",
  "challenge",
  "plan",
  "lab",
  "lesson?step=4",
  "pair",
  "notes",
  "cases",
  "saved",
  "reports",
  "datasets",
  "fleet",
  "experiments",
  "gauge",
  "capability",
  "reduce",
  "methods",
  "sandbox?part=1200",
  "refitting",
  "landscape",
  "ask",
  "causal",
  "dossier",
  "factory",
  "gym",
  "loop",
  "forecasts",
];
/** A few screens for each test, so that none comes near the time limit on a slow machine. */
const EACH = 6;
const GROUPS = Array.from({ length: Math.ceil(SCREENS.length / EACH) }, (_, index) =>
  SCREENS.slice(index * EACH, (index + 1) * EACH),
);
for (const theme of ["light", "dark"] as const) {
  for (const [size, width] of Object.entries({ phone: 375, desktop: 1440 })) {
    for (const [number, screens] of GROUPS.entries())
      test(`${theme}, ${size}: accessible and fit, group ${number + 1}`, async ({
        page,
        browserName,
      }, info) => {
        test.slow();
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.setViewportSize({ width, height: 900 });
        for (const name of screens) {
          await page.goto(`/${name}`);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await expect(page.getByText(/^Loading/)).toHaveCount(0);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow, name).toBe(0);
          if (browserName !== "chromium") continue;
          const { violations } = await new AxeBuilder({ page }).analyze();
          expect(violations.map((v) => [name, v.id, v.nodes.map((n) => n.html)])).toEqual([]);
          const file = `${theme}-${size}-${name.replace(/\W/g, "-")}.png`;
          await page.screenshot({ path: info.outputPath(file), fullPage: true });
        }
      });
  }
}

test("the drift map works from the keyboard and is read aloud", async ({ page }) => {
  await page.goto("/drift?signal=S001&period=3");
  const map = page.getByRole("slider", { name: "Shift of every signal in every period" });
  await expect(map).toHaveAttribute("aria-valuetext", /^S001, period 3, /);
  await map.press("ArrowRight");
  await map.press("ArrowDown");
  await expect(map).toHaveAttribute("aria-valuetext", /^S002, period 4, /);
  await expect(page).toHaveURL(/signal=S002/);
  await page.getByRole("link", { name: "Open S002" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "S002" })).toBeVisible();
});

test("an event leads to its signals, and claims no cause", async ({ page }) => {
  await page.goto("/overview");
  await page.getByRole("link", { name: "Around 23 Apr" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Around 23 Apr" })).toBeVisible();
  await expect(page.getByText(/That these signals are connected/)).toBeVisible();
  await page.getByRole("link", { name: "S060" }).click();
  await expect(page.getByText(/Changed around 23 Apr \(21 Apr to 28 Apr\)/)).toBeVisible();
  await page.goto("/changes/999");
  await expect(page.getByRole("alert")).toContainText("Nothing at");
});

test("the time machine hides what came later, and plays", async ({ page }) => {
  await page.goto("/time?delay=2");
  await expect(page.getByRole("heading", { name: /^You are in / })).toBeVisible();
  await expect(page.getByText(/^results until/)).toBeVisible();
  const rows = page.getByRole("table").last().getByRole("row");
  await expect(rows).toHaveCount(2);
  await page.getByRole("slider", { name: "Day", exact: true }).press("ArrowRight");
  await expect(rows).toHaveCount(3);
  await expect(page).toHaveURL(/at=2/);
  await page.getByRole("button", { name: "Play" }).click();
  await expect(rows).toHaveCount(4);
  await page.getByRole("button", { name: "Pause" }).click();
});

test("a control chart follows its settings, and counts looks at comparisons", async ({ page }) => {
  await page.goto("/charts");
  await expect(page.getByRole("img", { name: /^S060, Individuals/ })).toBeVisible();
  await page.getByRole("radio", { name: "EWMA" }).click();
  await expect(page.getByRole("img", { name: /^S060, EWMA/ })).toBeVisible();
  await expect(page).toHaveURL(/kind=ewma/);
  await page.goto("/compare");
  await expect(page.getByText(/This is look 1 /)).toBeVisible();
  await page.getByRole("radio", { name: "Just before, same length" }).click();
  await expect(page.getByText(/This is look 2 /)).toBeVisible();
});

test("an alert rule says what chance would do", async ({ page }) => {
  await page.goto("/alerts");
  await expect(page.getByText(/in a random order, where nothing lasts, gave/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Daily digest" })).toBeVisible();
});

test("claims that failed stay in the list", async ({ page }) => {
  await page.goto("/evidence");
  await page.getByRole("radio", { name: "Did not hold" }).click();
  await expect(
    page.getByRole("heading", {
      name: "Signals that read differently in failed parts keep doing so",
    }),
  ).toBeVisible();
  await expect(page).toHaveURL(/status=failed/);
  await expect(page.getByRole("link", { name: "dce414e" })).toBeVisible();
});

test("a claim is asked every question, and tries are counted", async ({ page }) => {
  await page.goto("/challenge?signal=S001");
  await expect(page.getByText("Is it only the calendar?")).toBeVisible();
  await expect(page.getByText(/You have challenged 1 claim /)).toBeVisible();
  await page.getByRole("radio", { name: "shifted in a period" }).click();
  await expect(page.getByText("Did the readings move, or the measuring?")).toBeVisible();
  await expect(page.getByText(/You have challenged 2 claims /)).toBeVisible();
});

test("safeguards remove false finds, always under a Synthetic label", async ({ page }) => {
  await page.goto("/lesson");
  await expect(page.getByText(/None of them really is\./)).toBeVisible();
  await page.getByRole("button", { name: "Add a safeguard" }).click();
  await page.getByRole("button", { name: "Add a safeguard" }).click();
  await page.getByRole("button", { name: "Add a safeguard" }).click();
  await expect(page.getByText(/where 0\.5 is nothing/)).toBeVisible();
  // One on the title, and one inside each of the three boxes.
  await expect(page.getByText("Synthetic", { exact: true })).toHaveCount(4);
});

test("groups in the rail open and close, and never hide the current screen", async ({ page }) => {
  await page.goto("/overview");
  await expect(page.getByRole("link", { name: "Fault lab" })).toBeHidden();
  await page.getByRole("button", { name: "Evidence" }).click();
  await page.getByRole("link", { name: "Fault lab" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Fault lab" })).toBeVisible();
  await page.getByRole("button", { name: "Evidence" }).click({ force: true });
  await expect(page.getByRole("link", { name: "Fault lab" })).toBeVisible();
});

test("a note stays with its signal and can be settled", async ({ page }) => {
  await page.goto("/signals?signal=S060");
  await page.getByRole("button", { name: "Write a note" }).click();
  await page.getByLabel("In a few words").fill("Looked at with the team");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Looked at with the team")).toBeVisible();
  await page.getByRole("button", { name: "Records" }).click();
  await page.getByRole("link", { name: "Notes", exact: true }).click();
  await expect(page.getByRole("link", { name: "About S060" })).toBeVisible();
  await page.getByRole("button", { name: "Settle: Looked at with the team" }).click();
  await expect(page.getByText("Nothing is open")).toBeVisible();
});

test("a case goes from an event to a decision", async ({ page, browserName }) => {
  await page.goto("/changes/1");
  await page.getByRole("button", { name: "Open a case" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "What changed around 23 Apr?" }),
  ).toBeVisible();
  await page.getByLabel("Another explanation").fill("A new batch of material");
  await page.getByRole("button", { name: "Add explanation" }).click();
  await expect(page.getByText(/it will always look right/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Close case" })).toBeDisabled();
  await page.getByLabel("What was decided, and why").fill("We do not know");
  if (browserName === "chromium") {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
  }
  await page.getByRole("button", { name: "Close case" }).click();
  await expect(page.getByText(/^Closed\./)).toBeVisible();
});

test("a view is saved and found again by name", async ({ page }) => {
  await page.goto("/drift?show=readings");
  await page.getByRole("button", { name: "Save this view" }).click();
  await page.getByLabel("Name of the workspace").fill("Monday review");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Name or number" }).fill("monday");
  // Saved things are fetched when the search opens, so wait for them before choosing.
  await expect(page.getByRole("option", { name: /Monday review/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Drift map" }).last()).toHaveAttribute(
    "href",
    /show=readings/,
  );
});

test("an edition says what differs, and carries its limits", async ({ page }) => {
  await page.goto("/reports");
  await expect(page.getByRole("checkbox", { name: /Limits/ })).toBeDisabled();
  await page.getByRole("button", { name: "Make this edition" }).click();
  await expect(page.getByRole("heading", { name: /What differs from the edition/ })).toBeVisible();
  await expect(page.getByText("A shift is not a fault.")).toBeVisible();
});

test("with sign-in on, nothing shows before it", async ({ page }) => {
  let name: string | null = null;
  await page.route("**/api/me", (route) =>
    route.fulfill({ json: { sign_in: true, name, role: name ? "engineer" : null } }),
  );
  await page.route("**/api/sign-in", (route) => {
    name = "en";
    return route.fulfill({ json: { sign_in: true, name, role: "engineer" } });
  });
  await page.goto("/overview");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await page.getByLabel("Name").fill("en");
  await page.getByLabel("Password").fill("a test password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  await expect(page.getByText(/^en, engineer\./)).toBeVisible();
});

test("an experiment is planned and its sheet can be saved", async ({ page }) => {
  await page.goto("/experiments");
  await page.getByRole("button", { name: "Plan the runs" }).click();
  await expect(page.getByText(/The chance of finding a change/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save Run sheet" })).toBeVisible();
});

test("a gauge study and a capability need data from the user", async ({ page }) => {
  await page.goto("/gauge");
  await expect(page.getByRole("button", { name: "Split the spread" })).toBeDisabled();
  await page.getByRole("button", { name: "Use the published example" }).click();
  await page.getByRole("button", { name: "Split the spread" }).click();
  await expect(page.getByText(/groups of parts apart/)).toBeVisible();
  await page.goto("/capability");
  await expect(page.getByRole("button", { name: "Judge it" })).toBeDisabled();
  await expect(page.getByText(/never from this tool/)).toBeVisible();
});

test("the queue shows how far each rank could move, and which parts it declines", async ({
  page,
}) => {
  await page.goto("/queue");
  await expect(page.getByRole("columnheader", { name: "If refitted" })).toBeVisible();
  await expect(page.getByText("Not scored").first()).toBeVisible();
  await expect(page.getByText("Unlike what it learned from").first()).toBeVisible();
});

test("a reading moved in the sandbox is scored again", async ({ page }) => {
  await page.goto("/sandbox?part=1200");
  await expect(page.getByRole("status").filter({ hasText: "Risk score" })).toBeVisible();
  await expect(page.getByRole("slider").first()).toBeVisible();
  await page.getByRole("slider").first().press("End");
  await expect(page.getByRole("button", { name: "Put every reading back" })).toBeEnabled();
});

test("refitting says what could and could not be concluded", async ({ page }) => {
  await page.goto("/refitting");
  await expect(
    page.getByText(/every interval of the difference includes zero|beyond what chance/),
  ).toBeVisible();
  await expect(page.getByText(/moved across more than/)).toBeVisible();
});

test("the assistant answers with receipts and says what it cannot", async ({ page }) => {
  await page.goto("/ask");
  await page.getByRole("button", { name: "What changed in early September?" }).click();
  await expect(page.getByRole("heading", { name: "What the data cannot say" })).toBeVisible();
  await expect(page.getByText("This product does not say why a part failed").first()).toBeVisible();
});

test("causal readiness marks the diagram as an assumption and names what is missing", async ({
  page,
}) => {
  await page.goto("/causal");
  await page.getByRole("button", { name: "What would it take?" }).click();
  await expect(page.getByRole("heading", { name: "If your diagram is right" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Would have to be recorded" })).toBeVisible();
});

test("a dossier lists its gaps first and can be downloaded", async ({ page }) => {
  await page.goto("/dossier");
  await expect(page.getByRole("heading", { name: "Gaps" })).toBeVisible();
  await expect(page.getByText(/Not reviewed by anyone qualified/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Download as Markdown" })).toBeVisible();
});

test("the landscape moves its cursor by keyboard", async ({ page }) => {
  await page.goto("/landscape");
  const surface = page.getByRole("slider", { name: "Landscape of the record" });
  await surface.focus();
  const before = await surface.getAttribute("aria-valuenow");
  await surface.press("ArrowRight");
  await expect(surface).not.toHaveAttribute("aria-valuenow", before ?? "");
});

test("the experiment loop proposes runs for a person to approve", async ({ page }) => {
  await page.goto("/loop");
  await expect(page.getByRole("button", { name: "Approve run 1" })).toBeVisible();
  await expect(page.getByText("Synthetic", { exact: true }).first()).toBeVisible();
});

test("any part can be found, and results stay hidden until asked for", async ({ page }) => {
  await page.goto("/parts");
  await expect(page.getByRole("link", { name: "1", exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Testing found" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Failed" }).click();
  await expect(page.getByRole("columnheader", { name: "Testing found" })).toBeVisible();
  await page.getByLabel("Part number").fill("12");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Part 12" })).toBeVisible();
  await page.getByRole("radio", { name: "Over the whole record" }).click();
  await expect(page.getByText(/Nobody could have known it at the time/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 1, name: "Parts" })).toBeVisible();
});

test("a signal says what repeats it, steps on, and can be pinned", async ({ page }) => {
  await page.goto("/signals?signal=S060&sort=signal&descending=false");
  await expect(page.getByText(/Moves with S300 and S301/)).toBeVisible();
  await page.getByRole("button", { name: "Pin to compare" }).click();
  await expect(page.getByRole("heading", { name: "Pinned signals" })).toBeVisible();
  await page.keyboard.press("j");
  await expect(page.getByRole("heading", { level: 2, name: "S061" })).toBeVisible();
  await page.getByRole("radio", { name: "Part order" }).click();
  await expect(page).toHaveURL(/axis=order/);
  await page.getByRole("link", { name: /^Part 301, / }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Part 301" })).toBeVisible();
});

test("numbers leave with their source", async ({ page }) => {
  await page.goto("/overview");
  await page.getByRole("button", { name: "Save Failure rate by period" }).click();
  const saved = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Download numbers (CSV)" }).click();
  const file = await readFile(await (await saved).path(), "utf8");
  expect(file).toMatch(/^# Failure rate by period\..*\n# Manufacturing.*\n# McCann/);
  expect(file).toContain("Period 1,");
  await page.getByRole("button", { name: "Save Failure rate by period" }).click();
  const picture = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Download picture (PNG)" }).click();
  expect((await picture).suggestedFilename()).toBe("failure-rate-by-period.png");
});

test("the first start shows how far it has come, then opens by itself", async ({ page }) => {
  let done = false;
  await page.route("**/api/progress", (route) =>
    route.fulfill({
      json: { step: 3, steps: 5, title: "Scoring and explaining parts", done, failed: false },
    }),
  );
  await page.goto("/overview");
  await expect(page.getByText("Step 3 of 5: Scoring and explaining parts")).toBeVisible();
  done = true;
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
});

test("the tour starts only when asked, and can be left", async ({ page }) => {
  await page.goto("/overview");
  await expect(page.getByRole("complementary", { name: "Tour" })).toHaveCount(0);
  await page.getByRole("button", { name: "Take the tour" }).click();
  for (let step = 0; step < 4; step++)
    await page.getByRole("button", { name: "Next" }).last().click();
  await expect(page.getByText("5 of 5")).toBeVisible();
  await page.getByRole("button", { name: "End tour" }).click();
  await expect(page.getByRole("complementary", { name: "Tour" })).toHaveCount(0);
});
