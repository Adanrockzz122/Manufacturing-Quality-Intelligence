import type { SimulationRequest, SimulationResponse } from "../../api/client";
import { percent } from "../../lib/format";

/** The router reads this file to check addresses, so it must not import any chart code. */

/** The form, in the units people type. Amounts have no defaults: SECOM holds no costs, and an
 * invented one could be mistaken for a fact. */
export const FIELDS = [
  { key: "parts", label: "Parts made", hint: "", min: 1, max: 1e9, whole: true },
  { key: "rate", label: "Parts that fail", hint: "%", min: 0, max: 100, whole: false },
  { key: "inspect", label: "Parts inspected", hint: "%", min: 1, max: 100, whole: false },
  { key: "inspection", label: "Cost of one inspection", hint: "", min: 0, max: 1e12, whole: false },
  {
    key: "found",
    label: "Cost of a failure found by inspection",
    hint: "",
    min: 0,
    max: 1e12,
    whole: false,
  },
  {
    key: "escaped",
    label: "Cost of a failure that escapes",
    hint: "",
    min: 0,
    max: 1e12,
    whole: false,
  },
  {
    key: "caught",
    label: "Failures an inspection catches",
    hint: "%",
    min: 0,
    max: 100,
    whole: false,
  },
  {
    key: "alarms",
    label: "Good parts wrongly rejected",
    hint: "%",
    min: 0,
    max: 100,
    whole: false,
  },
  {
    key: "alarm",
    label: "Cost of a wrong rejection",
    hint: "",
    min: 0,
    max: 1e12,
    whole: false,
  },
] as const;
export type Key = (typeof FIELDS)[number]["key"];
export type Entries = Record<Key, string>;
export type PolicySearch = Partial<Record<Key, number>>;

/** Left empty, these mean a perfect inspection, and the form says so. */
export const OPTIONAL: ReadonlySet<Key> = new Set(["caught", "alarms", "alarm"]);

/** Why an entry cannot be used, or undefined if it can. */
export function problemWith(key: Key, text: string): string | undefined {
  const field = FIELDS.find((f) => f.key === key);
  if (!field) return undefined;
  if (text.trim() === "") return OPTIONAL.has(key) ? undefined : "Enter a number.";
  const value = Number(text);
  if (!Number.isFinite(value)) return "Use digits only, such as 1500 or 2.5.";
  if (field.whole && !Number.isInteger(value)) return "Use a whole number.";
  if (value < field.min) return `Use ${field.min} or more.`;
  if (value > field.max) return `Use ${field.max.toLocaleString("en-GB")} or less.`;
  return undefined;
}

export function readPolicySearch(raw: Record<string, unknown>): PolicySearch {
  const search: PolicySearch = {};
  for (const { key } of FIELDS) {
    const value = raw[key];
    if (typeof value === "number" && !problemWith(key, String(value))) search[key] = value;
  }
  return search;
}

export const entriesFrom = (search: PolicySearch): Entries => {
  const text = (key: Key) => (search[key] === undefined ? "" : String(search[key]));
  return {
    parts: text("parts"),
    rate: text("rate"),
    inspect: text("inspect"),
    inspection: text("inspection"),
    found: text("found"),
    escaped: text("escaped"),
    caught: text("caught"),
    alarms: text("alarms"),
    alarm: text("alarm"),
  };
};

/** Every usable entry, as numbers. */
export function searchFrom(entries: Entries): PolicySearch {
  const search: PolicySearch = {};
  for (const { key } of FIELDS) {
    if (entries[key].trim() !== "" && !problemWith(key, entries[key]))
      search[key] = Number(entries[key]);
  }
  return search;
}

/** The request, once every entry can be used. */
export function policyFrom(search: PolicySearch): SimulationRequest | undefined {
  const { parts, rate, inspect, inspection, found, escaped } = search;
  const { caught = 100, alarms = 0, alarm = 0 } = search;
  if (
    parts === undefined ||
    rate === undefined ||
    inspect === undefined ||
    inspection === undefined ||
    found === undefined ||
    escaped === undefined
  )
    return undefined;
  return {
    parts,
    failure_rate: rate / 100,
    inspected_share: inspect / 100,
    inspection_cost: inspection,
    found_failure_cost: found,
    escaped_failure_cost: escaped,
    caught_share: caught / 100,
    false_alarm_share: alarms / 100,
    false_alarm_cost: alarm,
  };
}

/** Undoes the division above without leaving 6.6000000000000005 in the form. */
const toPercent = (share: number) => Number((share * 100).toPrecision(12));

export const searchFromPolicy = (policy: SimulationRequest): PolicySearch => ({
  parts: policy.parts,
  rate: toPercent(policy.failure_rate),
  inspect: toPercent(policy.inspected_share),
  inspection: policy.inspection_cost,
  found: policy.found_failure_cost,
  escaped: policy.escaped_failure_cost,
  ...(isPerfect(policy)
    ? {}
    : {
        caught: toPercent(policy.caught_share ?? 1),
        alarms: toPercent(policy.false_alarm_share ?? 0),
        alarm: policy.false_alarm_cost ?? 0,
      }),
});

/** Whether inspection catches everything and never rejects a good part at a cost. */
export const isPerfect = (policy: SimulationRequest) =>
  (policy.caught_share ?? 1) === 1 &&
  (policy.false_alarm_share ?? 0) * (policy.false_alarm_cost ?? 0) === 0;

const amountFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
export const amount = (value: number) => {
  const size = amountFormat.format(Math.abs(value));
  return value < 0 && size !== "0" ? `−${size}` : size;
};

/** What the result means, in one or two sentences. */
export function conclusion(result: SimulationResponse): string {
  const { break_even_recall: needed, recall, assumptions, saving } = result;
  if (needed === null)
    return "Under these assumptions no inspection of this size pays for itself, even if it looks at every failure.";
  const random = result.saving_with_random_inspection;
  const start =
    needed === 0
      ? "This inspection costs nothing, so there is nothing to earn back. "
      : `To pay for itself, this inspection must reach at least ${percent(needed)} of the failures. `;
  return (
    start +
    `Picking parts at random would reach ${percent(assumptions.inspected_share)}. ` +
    `The model reached ${percent(recall.value)} on later production. ` +
    (random > saving.value
      ? "Picking at random comes out ahead."
      : random < saving.value
        ? "Following the model comes out ahead, but its interval is wide."
        : "The two come out equal.")
  );
}
