import { expect, it } from "vitest";

import { PERIODS, SHIFTS } from "../gallery/sample";
import { day, percent } from "../lib/format";
import type { Colours } from "./Chart";
import { rateOption, shiftOption } from "./options";

const COLOURS: Colours = {
  surface: "white",
  ink: "black",
  muted: "grey",
  line: "silver",
  accent: "teal",
  "shift-0": "lightgrey",
  "shift-1": "",
  "shift-2": "",
  "shift-4": "",
  "shift-3": "brown",
};

it("draws each rate with its interval", () => {
  const { series } = rateOption(PERIODS)(COLOURS) as { series: { data: unknown[] }[] };
  expect(series[0]?.data[0]).toEqual([0, 0.092, 0.187]);
  expect(series[1]?.data[0]).toBe(0.133);
});

it("draws shifts as a share of the signals compared", () => {
  const { series } = shiftOption(SHIFTS)(COLOURS) as {
    series: { data: { value: number }[] }[];
  };
  expect(series[0]?.data[0]?.value).toBeCloseTo(188 / 574);
});

it("copes with no data", () => {
  expect(() => rateOption([])(COLOURS)).not.toThrow();
});

it("shows times as recorded, whatever the reader's time zone", () => {
  expect(day("2008-07-19T23:55:00")).toBe("19 Jul");
  expect(day("2008-07-19T00:05:00")).toBe("19 Jul");
  expect(percent(0.102)).toBe("10.2%");
});
