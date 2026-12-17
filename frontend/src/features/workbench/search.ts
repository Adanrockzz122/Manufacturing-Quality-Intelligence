/** Address state of the workbench. The router reads this file, so it must not import charts. */
import { SIGNAL_NAMES } from "../search";

const signalFrom = (raw: unknown) => SIGNAL_NAMES.find((name) => name === raw);
const whole = (raw: unknown, low: number, high: number, usual: number) => {
  const value = Number(raw);
  return raw !== undefined && Number.isInteger(value) && value >= low && value <= high
    ? value
    : usual;
};
const one = <T extends string | number>(raw: unknown, from: readonly T[], usual: T) =>
  from.find((value) => value === raw) ?? usual;
const LAST = 10_000_000;

export interface ChartSearch {
  signal: string;
  kind: "individuals" | "ewma" | "cusum";
  limits: "resampled" | "textbook";
  from: number;
  to: number;
  perDay: number;
}
export const readChartSearch = (raw: Record<string, unknown>): ChartSearch => ({
  signal: signalFrom(raw.signal) ?? "S060",
  kind: one(raw.kind, ["individuals", "ewma", "cusum"] as const, "individuals"),
  limits: one(raw.limits, ["resampled", "textbook"] as const, "resampled"),
  from: whole(raw.from, 1, LAST, 1),
  to: whole(raw.to, 1, LAST, 392),
  perDay: one(raw.perDay, [0.1, 0.2, 0.5, 1, 2, 5, 10, 20], 1),
});
export const CHART_DEFAULTS = readChartSearch({});

export interface CompareSearch {
  from: number;
  to: number;
  reference: "before" | "previous" | "window" | "range";
  refFrom: number;
  refTo: number;
}
export const readCompareSearch = (raw: Record<string, unknown>): CompareSearch => ({
  from: whole(raw.from, 1, LAST, 730),
  to: whole(raw.to, 1, LAST, 925),
  reference: one(raw.reference, ["before", "previous", "window", "range"] as const, "before"),
  refFrom: whole(raw.refFrom, 1, LAST, 1),
  refTo: whole(raw.refTo, 1, LAST, 392),
});
export const COMPARE_DEFAULTS = readCompareSearch({});

export interface TimeSearch {
  /** Which checkpoint, counting from one. */
  at: number;
  delay: number;
  signal: string;
}
export const readTimeSearch = (raw: Record<string, unknown>): TimeSearch => ({
  at: whole(raw.at, 1, 1000, 1),
  delay: whole(raw.delay, 0, 14, 2),
  signal: signalFrom(raw.signal) ?? "S060",
});
export const TIME_DEFAULTS = readTimeSearch({});

export interface RuleSearch {
  watch: "readings" | "measuring";
  distance: number;
  hold: number;
  families: number;
  /** The day of the digest. Undefined means the latest with anything to say. */
  day?: string;
}
const HALVES = Array.from({ length: 11 }, (_, index) => 1 + index / 2);
export const readRuleSearch = (raw: Record<string, unknown>): RuleSearch => ({
  watch: one(raw.watch, ["readings", "measuring"] as const, "readings"),
  distance: one(raw.distance, HALVES, 2),
  hold: whole(raw.hold, 1, 6, 2),
  families: whole(raw.families, 1, 30, 5),
  day: typeof raw.day === "string" && /^\d{4}-\d\d-\d\d$/.test(raw.day) ? raw.day : undefined,
});
export const RULE_DEFAULTS = readRuleSearch({});
