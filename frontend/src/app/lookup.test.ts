import { expect, it } from "vitest";

import { lookUp } from "./lookup";

const titles = (text: string) => lookUp(text).map((f) => f.title);

it.each([
  ["1400", ["Part 1400"]],
  ["part 12", ["Part 12"]],
  ["period 7", ["Period 7"]],
  ["p7", ["Period 7"]],
  ["drift", ["Drift map"]],
  ["S589", ["S589"]],
  ["", []],
  ["nothing like this", []],
])("finds what %j means", (text, expected) => {
  expect(titles(text).slice(0, Math.max(1, expected.length))).toEqual(expected);
});

it("offers a short number as a signal first, and as a part last", () => {
  expect(titles("60")[0]).toBe("S060");
  expect(titles("60").at(-1)).toBe("Part 60");
});

it("puts titles that start with the text first", () => {
  expect(titles("compare")[0]).toMatch(/^Compare/);
});

it("finds saved things by name", () => {
  const mine = { key: "1", title: "My workspace", kind: "workspace", address: "/saved" };
  expect(lookUp("work", [mine])).toContainEqual(mine);
});
