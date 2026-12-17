import { describe, expect, it } from "vitest";

import cases from "../../../../tests/simulator_cases.json";
import type { SimulationResponse } from "../../api/client";
import {
  amount,
  conclusion,
  entriesFrom,
  policyFrom,
  problemWith,
  readPolicySearch,
  searchFrom,
  searchFromPolicy,
} from "./policy";
import { savingAt } from "./saving";

const caution = { message: "", holdout_roc_auc: { value: 0.539, low: 0.425, high: 0.65 } };

describe("the saving", () => {
  it.each(cases)("matches Python: $assumptions", (expected) => {
    const { assumptions, recall, saving } = expected;
    const ends = [savingAt(assumptions, recall.low), savingAt(assumptions, recall.high)];
    expect(savingAt(assumptions, recall.value)).toBeCloseTo(saving.value, 6);
    expect(Math.min(...ends)).toBeCloseTo(saving.low, 6);
    expect(Math.max(...ends)).toBeCloseTo(saving.high, 6);
    expect(savingAt(assumptions, assumptions.inspected_share)).toBeCloseTo(
      expected.saving_with_random_inspection,
      6,
    );
    if (expected.break_even_recall)
      expect(savingAt(assumptions, expected.break_even_recall)).toBeCloseTo(0, 6);
  });
});

describe("the form", () => {
  it.each([
    ["parts", "", "Enter a number."],
    ["parts", "12.5", "Use a whole number."],
    ["parts", "0", "Use 1 or more."],
    ["rate", "101", "Use 100 or less."],
    ["inspection", "-1", "Use 0 or more."],
    ["found", "£20", "Use digits only, such as 1500 or 2.5."],
    ["found", "1e999", "Use digits only, such as 1500 or 2.5."],
    ["escaped", "0.5", undefined],
  ] as const)("judges %s = %j", (key, text, problem) => {
    expect(problemWith(key, text)).toBe(problem);
  });

  it("asks for nothing until every assumption is there, and invents none", () => {
    expect(policyFrom({})).toBeUndefined();
    expect(policyFrom({ parts: 10, rate: 1, inspect: 20, inspection: 1, found: 1 })).toBe(
      undefined,
    );
    expect(Object.values(entriesFrom({}))).toEqual(["", "", "", "", "", "", "", "", ""]);
  });

  it("survives the trip through an address and a saved scenario", () => {
    const search = { parts: 1000, rate: 6.6, inspect: 15, inspection: 0, found: 1.5, escaped: 9 };
    expect(readPolicySearch(search)).toEqual(search);
    expect(searchFrom(entriesFrom(search))).toEqual(search);
    const policy = policyFrom(search);
    if (!policy) throw new Error("incomplete");
    expect(searchFromPolicy(policy)).toEqual(search);
    const imperfect = { ...search, caught: 70, alarms: 5, alarm: 20 };
    const careful = policyFrom(imperfect);
    if (!careful) throw new Error("incomplete");
    expect(careful.caught_share).toBe(0.7);
    expect(searchFromPolicy(careful)).toEqual(imperfect);
    expect(readPolicySearch({ parts: -1, rate: "6", extra: 2 })).toEqual({});
  });
});

describe("the conclusion", () => {
  const result = (index: number): SimulationResponse => {
    const found = cases[index];
    if (!found) throw new Error("no case");
    return { ...found, caution };
  };

  it("says what it takes to break even, and which choice comes out ahead", () => {
    expect(conclusion(result(0))).toContain("must reach at least 6.1% of the failures");
    expect(conclusion(result(0))).toContain("Following the model comes out ahead");
    const worse = { ...result(0), saving: { value: 100, low: 0, high: 200 } };
    expect(conclusion(worse)).toContain("Picking at random comes out ahead");
  });

  it("says so when nothing could pay off", () => {
    expect(conclusion(result(2))).toContain("no inspection of this size pays for itself");
  });

  it("writes amounts without a currency or a negative zero", () => {
    expect([1234.4, -50, -0.2].map(amount)).toEqual(["1,234", "−50", "0"]);
  });
});
