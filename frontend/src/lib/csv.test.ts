import { expect, it } from "vitest";

import { csvCell, fileName, toCsv } from "./csv";

it.each([
  ["=1+1", "'=1+1"],
  ["@name", "'@name"],
  ["-2.5", "-2.5"],
  ["-2.5%", "-2.5%"],
  ["-cmd", "'-cmd"],
  ['say "yes", now', '"say ""yes"", now"'],
  [null, ""],
])("writes %j safely", (value, expected) => {
  expect(csvCell(value)).toBe(expected);
});

it("puts the source first, on lines of its own", () => {
  expect(toCsv(["SECOM,\nCC BY"], [["a", 1]])).toBe("# SECOM, CC BY\na,1\n");
});

it("names files after what they hold", () => {
  expect(fileName("Failure rate, by period?", "csv")).toBe("failure-rate-by-period.csv");
});
