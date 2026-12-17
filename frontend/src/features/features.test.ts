import { describe, expect, it } from "vitest";

import type { Measurement } from "../api/client";
import { PERIODS } from "../gallery/sample";
import { signed } from "../lib/format";
import { levelOf } from "../strip/layout";
import {
  matchSignals,
  QUEUE_DEFAULTS,
  readOverviewSearch,
  readQueueSearch,
  readSignalsSearch,
  SIGNALS_DEFAULTS,
} from "./search";
import { rangeOf, shareByBin } from "./signals/options";
import {
  describeLink,
  describeShift,
  describeSpread,
  headline,
  LINK_STEPS,
  linksLasted,
  shiftsExpected,
  shiftSteps,
} from "./words";

describe("addresses", () => {
  it("drops periods and signals that cannot exist", () => {
    expect(readOverviewSearch({ period: 0, signal: "S591" })).toEqual({});
    expect(readOverviewSearch({ period: "3", signal: "S590" })).toEqual({
      period: 3,
      signal: "S590",
    });
  });

  it("replaces unusable filters with defaults", () => {
    expect(readSignalsSearch({ only: "x", sort: 4, measure: null, signal: "s1" })).toEqual(
      SIGNALS_DEFAULTS,
    );
  });

  it("never reveals results from an unusable address", () => {
    expect(readQueueSearch({ inspect: 7, page: -1, results: "yes" })).toEqual(QUEUE_DEFAULTS);
    expect(QUEUE_DEFAULTS.results).toBe(false);
    expect(readQueueSearch({ inspect: 35, page: 3, results: true })).toEqual({
      inspect: 35,
      page: 3,
      scored: "holdout",
      usual: "before",
      results: true,
    });
  });

  it("finds signals by number or by name", () => {
    expect(matchSignals("060")).toEqual(["S060"]);
    expect(matchSignals(" s060 ")).toEqual(["S060"]);
    expect(matchSignals("")).toEqual([]);
    expect(matchSignals("pump")).toEqual([]);
  });
});

describe("wording", () => {
  it("never softens a difference that did not last", () => {
    const check = { signals: 8, parts: 471, failures: 26, p: 0.44, held: false };
    const effect = { value: 0.506, low: 0.44, high: 0.57 };
    expect(linksLasted({ ...check, effect })).toMatch(/^This did not last/);
    expect(linksLasted({ ...check, effect, held: true })).not.toContain("did not last");
  });

  it("says a period stands out only beyond what was to be expected", () => {
    const usual = { value: 24, low: 5, high: 95 };
    expect(shiftsExpected(264, usual)).toContain("This period stands out");
    expect(shiftsExpected(95, usual)).toContain("does not stand out");
    expect(shiftsExpected(2, usual)).toContain("changed less");
  });

  it("gives distances a direction", () => {
    expect([2.44, -1, 0.04].map(describeSpread)).toEqual([
      "2.4 spreads above usual",
      "1.0 spread below usual",
      "at the usual level",
    ]);
  });

  it("gives zero no sign", () => {
    expect([-0.004, 0.21, -0.21].map(signed)).toEqual(["0.00", "+0.21", "−0.21"]);
  });

  it("gives the latest rate with its interval", () => {
    expect(headline(PERIODS)).toContain("2.6%, with a 95% interval of 1.1% to 5.8%");
    expect(headline([])).toBe("");
  });

  it("claims a difference only when it is clear, and never a cause", () => {
    expect(describeLink({ effect: 0.61, linked: true })).toBe("higher in failed parts, AUC 0.610");
    expect(describeLink({ effect: 0.39, linked: true })).toBe("lower in failed parts, AUC 0.390");
    expect(describeLink({ effect: 0.67, linked: false })).toMatch(/^no clear difference/);
    expect(describeLink({ effect: null, linked: false })).toMatch(/never changes/);
  });

  it("starts colour exactly where a shift starts to count", () => {
    const steps = shiftSteps(0.2);
    expect(levelOf(0.19, steps)).toBe(0);
    expect(levelOf(0.21, steps)).toBe(1);
    expect(describeShift(0.2)(0.19)).toMatch(/^did not shift/);
    expect(describeShift(0.2)(0.21)).toMatch(/^shifted/);
    expect(levelOf(-0.1, LINK_STEPS)).toBe(3);
  });
});

describe("a signal's values", () => {
  const usual = Array.from({ length: 500 }, (_, index) => index / 100);

  it("keeps extreme values off the chart, and counts them", () => {
    const range = rangeOf([...usual, 1e6], false);
    expect(range.high).toBeLessThan(6);
    expect(range.beyond).toBe(1);
    expect(rangeOf([...usual, 1e6], true)).toMatchObject({ beyond: 0 });
  });

  it("never draws an axis past the real extremes", () => {
    expect(rangeOf(usual, false).low).toBe(0);
    expect(rangeOf([...usual, 1e6], true)).toMatchObject({ low: 0, high: 1e6 });
  });

  it("copes with one value, or none", () => {
    for (const values of [[3], []]) {
      const range = rangeOf(values, false);
      expect(range.high).toBeGreaterThan(range.low);
    }
  });

  it("gives passed and failed parts shares of their own group", () => {
    const measurements: Measurement[] = usual.map((value, index) => ({
      part_id: index,
      tested_at: "2030-01-01T00:00:00",
      failed: index % 10 === 0,
      value,
    }));
    const { passed, failed } = shareByBin(measurements, rangeOf(usual, true));
    const total = (shares: number[]) => shares.reduce((sum, share) => sum + share, 0);
    expect(total(passed)).toBeCloseTo(1);
    expect(total(failed)).toBeCloseTo(1);
  });
});
