/** The state each screen keeps in its address. Anything unusable falls back to a default. */

export const SIGNAL_NAMES: readonly string[] = Array.from(
  { length: 590 },
  (_, index) => `S${String(index + 1).padStart(3, "0")}`,
);

const signalFrom = (raw: unknown) => SIGNAL_NAMES.find((name) => name === raw);

/** Periods count from one in the address, as they do on screen. */
function periodFrom(raw: unknown) {
  const period = Number(raw);
  return Number.isInteger(period) && period >= 1 && period <= 99 ? period : undefined;
}

export const KINDS = ["all", "readings", "measuring"] as const;

export interface OverviewSearch {
  /** Undefined means the latest. */
  period?: number;
  signal?: string;
  /** Undefined means periods. */
  by?: "weeks";
  /** Which shifts to draw. Undefined means all. */
  kind?: (typeof KINDS)[number];
}

export const readOverviewSearch = (raw: Record<string, unknown>): OverviewSearch => ({
  period: periodFrom(raw.period),
  signal: signalFrom(raw.signal),
  by: raw.by === "weeks" ? "weeks" : undefined,
  kind: KINDS.find((kind) => kind === raw.kind && kind !== "all"),
});

export const MEASURES = ["shift", "link"] as const;
export const COLUMNS = ["signal", "shift", "effect", "trend", "likeness", "missing"] as const;

export interface SignalsSearch {
  signal: string;
  measure: (typeof MEASURES)[number];
  period?: number;
  find: string;
  only: "all" | "shifted" | "linked";
  sort: (typeof COLUMNS)[number];
  descending: boolean;
  /** Charts by calendar time or by the order parts were made in. */
  axis: "time" | "order";
  /** Up to four signals kept on screen together. */
  pins: string[];
}

export const MAX_PINS = 4;

const pinsFrom = (raw: unknown) =>
  Array.isArray(raw)
    ? [...new Set(raw.flatMap((name: unknown) => signalFrom(name) ?? []))].slice(0, MAX_PINS)
    : [];

export function readSignalsSearch(raw: Record<string, unknown>): SignalsSearch {
  return {
    signal: signalFrom(raw.signal) ?? "S060",
    measure: MEASURES.find((measure) => measure === raw.measure) ?? "shift",
    period: periodFrom(raw.period),
    find: typeof raw.find === "string" ? raw.find.slice(0, 10) : "",
    only: raw.only === "shifted" || raw.only === "linked" ? raw.only : "all",
    sort: COLUMNS.find((column) => column === raw.sort) ?? "shift",
    descending: raw.descending !== false,
    axis: raw.axis === "order" ? "order" : "time",
    pins: pinsFrom(raw.pins),
  };
}

export const SIGNALS_DEFAULTS = readSignalsSearch({});

/** Typing "60" or "s060" both find S060. */
export function matchSignals(text: string): string[] {
  const wanted = text.trim().toUpperCase();
  return wanted === "" ? [] : SIGNAL_NAMES.filter((name) => name.includes(wanted));
}

export const PAGE_SIZE = 50;

export interface QueueSearch {
  /** Percentage of parts inspected. */
  inspect: number;
  page: number;
  /** Whether to show what testing found. */
  results: boolean;
  /** Which scored parts: the holdout, or one of the two windows before it. */
  scored: (typeof SCORED)[number];
  /** Whether "usual" may include parts made later. */
  usual: "before" | "whole";
}

export const SCORED = ["window_1", "window_2", "holdout"] as const;

/** Shared by the queue and its parts, so that going back restores the queue. */
export function readQueueSearch(raw: Record<string, unknown>): QueueSearch {
  const inspect = Number(raw.inspect);
  const page = Number(raw.page);
  return {
    inspect: inspect >= 5 && inspect <= 50 && inspect % 5 === 0 ? inspect : 20,
    page: Number.isInteger(page) && page >= 1 && page <= 200 ? page : 1,
    results: raw.results === true,
    scored: SCORED.find((name) => name === raw.scored) ?? "holdout",
    usual: raw.usual === "whole" ? "whole" : "before",
  };
}

export const QUEUE_DEFAULTS = readQueueSearch({});

const dayFrom = (raw: unknown) =>
  typeof raw === "string" && /^\d{4}-\d\d-\d\d$/.test(raw) && !Number.isNaN(Date.parse(raw))
    ? raw
    : undefined;

export interface PartsSearch {
  period?: number;
  from?: string;
  to?: string;
  result: "all" | "failed" | "passed";
  results: boolean;
  sort: "time" | "far";
  descending: boolean;
  page: number;
  usual: "before" | "whole";
}

export function readPartsSearch(raw: Record<string, unknown>): PartsSearch {
  const page = Number(raw.page);
  return {
    period: periodFrom(raw.period),
    from: dayFrom(raw.from),
    to: dayFrom(raw.to),
    result: raw.result === "failed" || raw.result === "passed" ? raw.result : "all",
    results: raw.results === true,
    sort: raw.sort === "far" ? "far" : "time",
    descending: raw.descending === true,
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
    usual: raw.usual === "whole" ? "whole" : "before",
  };
}

export const PARTS_DEFAULTS = readPartsSearch({});

export interface DriftSearch {
  signal: string;
  period?: number;
  show: "all" | "readings" | "measuring";
  order: "file" | "family";
}

export function readDriftSearch(raw: Record<string, unknown>): DriftSearch {
  return {
    signal: signalFrom(raw.signal) ?? "S060",
    period: periodFrom(raw.period),
    show: KINDS.find((kind) => kind === raw.show) ?? "all",
    order: raw.order === "family" ? "family" : "file",
  };
}

export const DRIFT_DEFAULTS = readDriftSearch({});
