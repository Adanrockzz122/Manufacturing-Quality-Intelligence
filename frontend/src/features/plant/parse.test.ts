import { describe, expect, it } from "vitest";

import { numbers, numbersProblem, readFactors, readGauge } from "./parse";

describe("numbers", () => {
  it("reads any usual separator", () => {
    expect(numbers("1, 2;3\n-4.5")).toEqual([1, 2, 3, -4.5]);
    expect(numbersProblem("1, 2;3\n-4.5")).toBeUndefined();
  });
  it("names the word that is no number", () => {
    expect(numbersProblem("1 2 abc 4")).toContain("“abc” is not a number");
  });
});

describe("factors", () => {
  it("reads a name that has spaces, and ignores empty lines", () => {
    expect(readFactors("Oven heat 180 220\n\nTime 30 45\n")).toEqual({
      factors: [
        { name: "Oven heat", low: 180, high: 220 },
        { name: "Time", low: 30, high: 45 },
      ],
      problem: undefined,
    });
  });
  it.each([
    ["Time 30 45\nPressure 4", "Line 2 needs a name and two numbers"],
    ["Time 45 30", "Line 1: the low setting must be below the high one"],
    ["Time 30 45\nTime 1 2", "Line 2 repeats “Time”"],
  ])("says which line is wrong in %j", (text, problem) => {
    expect(readFactors(text).problem).toContain(problem);
  });
});

describe("gauge readings", () => {
  it("reads people and repeats", () => {
    const readings = [
      [
        [1, 2],
        [3, 4],
      ],
    ];
    expect(readGauge("1 2 | 3 4")).toEqual({ readings, problem: undefined });
  });
  it.each([
    ["1 2 | 3 4\n1 2", "Line 2 does not have 2 people"],
    ["1 2 | 3 4\n1 2 | 3", "Line 2: every person needs 2 readings"],
    ["1 2 | 3", "Line 1: every person needs 2 readings"],
    ["1 x | 3 4", "“x” is not a number"],
  ])("says which line is wrong in %j", (text, problem) => {
    expect(readGauge(text).problem).toContain(problem);
  });
});
