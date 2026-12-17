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

export interface OverviewSearch {
  /** Undefined means the latest. */
  period?: number;
  signal?: string;
}

export const readOverviewSearch = (raw: Record<string, unknown>): OverviewSearch => ({
  period: periodFrom(raw.period),
  signal: signalFrom(raw.signal),
});

export const MEASURES = ["shift", "link"] as const;
export const COLUMNS = ["signal", "shift", "effect", "trend", "missing"] as const;

export interface SignalsSearch {
  signal: string;
  measure: (typeof MEASURES)[number];
  period?: number;
  find: string;
  only: "all" | "shifted" | "linked";
  sort: (typeof COLUMNS)[number];
  descending: boolean;
}

export function readSignalsSearch(raw: Record<string, unknown>): SignalsSearch {
  return {
    signal: signalFrom(raw.signal) ?? "S060",
    measure: MEASURES.find((measure) => measure === raw.measure) ?? "shift",
    period: periodFrom(raw.period),
    find: typeof raw.find === "string" ? raw.find.slice(0, 10) : "",
    only: raw.only === "shifted" || raw.only === "linked" ? raw.only : "all",
    sort: COLUMNS.find((column) => column === raw.sort) ?? "shift",
    descending: raw.descending !== false,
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
}

/** Shared by the queue and its parts, so that going back restores the queue. */
export function readQueueSearch(raw: Record<string, unknown>): QueueSearch {
  const inspect = Number(raw.inspect);
  const page = Number(raw.page);
  return {
    inspect: inspect >= 5 && inspect <= 50 && inspect % 5 === 0 ? inspect : 20,
    page: Number.isInteger(page) && page >= 1 && page <= 200 ? page : 1,
    results: raw.results === true,
  };
}

export const QUEUE_DEFAULTS = readQueueSearch({});
