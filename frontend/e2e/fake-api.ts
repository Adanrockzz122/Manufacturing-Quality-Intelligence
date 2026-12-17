import type { Page } from "@playwright/test";

import type {
  CapacityPoint,
  Drift,
  LinksCheck,
  Measurement,
  ModelDetail,
  Overview,
  PartDetail,
  PartPage,
  PeriodShifts,
  ScenarioRequest,
  ScenarioResponse,
  ScoredPart,
  Signal,
  SignalDetail,
  SignalPage,
  SignalPeriod,
  SimulationRequest,
  SimulationResponse,
} from "../src/api/client";
import { savingAt } from "../src/features/simulator/saving";
import { CAUTION, PART_A, PERIODS, SHIFTS, SIGNALS } from "../src/gallery/sample";

/** Answers for the API, made from the gallery's synthetic data. The generated types keep their
 * shape honest: if the API changes, this stops compiling. */

const THRESHOLD = 0.2;
/** S010 never changes, S020 was never measured before, and S060 is linked to failure. */
export const CONSTANT = "S010";
export const NEW = "S020";
export const LINKED = "S060";

const signals: Signal[] = SIGNALS.map(({ signal, missing, effect }) => {
  const constant = signal === CONSTANT || effect === null;
  const linked = signal === LINKED;
  return {
    signal,
    missing,
    distinct: constant ? 1 : 900,
    effect: constant ? null : linked ? 0.612 : effect,
    effect_q: constant ? null : linked ? 0.021 : 0.6,
    time_correlation: constant ? null : -0.2,
    time_q: constant ? null : 0.01,
    linked,
  };
});

function shiftsOf(period: number): PeriodShifts {
  return {
    period,
    threshold: THRESHOLD,
    expected: period === 0 ? null : { value: 24, low: 5, high: 95 },
    signals: SIGNALS.map(({ signal, missing }, index) => {
      const value = period === 0 || signal === NEW ? null : ((index * 37 * period) % 300) / 100;
      return {
        signal,
        missing,
        missing_before: period === 0 ? null : index % 9 === 0 ? 0.6 : missing,
        shift_index: value,
        shifted: value === null ? null : value > THRESHOLD,
      };
    }),
  };
}

const links: LinksCheck = {
  signals: 8,
  parts: 471,
  failures: 26,
  effect: { value: 0.506, low: 0.441, high: 0.569 },
  p: 0.44,
  held: false,
};
const drift: Drift = { periods: [...PERIODS], shifts: [...SHIFTS] };
const overview: Overview = {
  credit: "",
  parts: 1568,
  failures: 104,
  signals: 590,
  weeks: [],
  periods: drift.periods,
  shifts: drift.shifts,
  linked_signals: signals.filter((s) => s.linked),
  links_check: links,
};

function detail(name: string): SignalDetail | undefined {
  const signal = signals.find((s) => s.signal === name);
  if (!signal) return undefined;
  const constant = signal.distinct === 1;
  const measurements: Measurement[] = Array.from({ length: 600 }, (_, index) => {
    const start = Date.parse("2030-03-04T00:00:00Z");
    return {
      part_id: index + 1,
      tested_at: new Date(start + index * 3.6e6 * 4).toISOString().slice(0, 19),
      failed: index % 15 === 0,
      // One extreme value, which would flatten the rest if it were drawn.
      value: constant ? 100 : index === 300 ? 1e6 : Math.sin(index * 12.9898) * 10,
    };
  });
  const periods: SignalPeriod[] = PERIODS.map(({ period }) => {
    const shift = shiftsOf(period).signals.find((s) => s.signal === name);
    return {
      period,
      low: -8,
      median: 0,
      high: 8,
      missing: 0.01,
      shift_index: shift?.shift_index ?? null,
      shifted: shift?.shifted ?? null,
    };
  });
  return { ...signal, passed_median: 0, passed_spread: 5, periods, measurements };
}

/** The earliest parts have no score. */
export const UNSCORED = 12;
const PARTS = 392;
const FAILURES = 24;

const queue: ScoredPart[] = Array.from({ length: PARTS }, (_, index) => ({
  part_id: 1176 + ((index * 151) % PARTS),
  tested_at: `2030-05-${String(1 + (index % 28)).padStart(2, "0")}T08:30:00`,
  scored_by: "holdout",
  risk: 0.2 / (1 + index / 40),
  risk_rank: index + 1,
  failed: index % 16 === 15,
}));
const capacity: CapacityPoint[] = [];
for (const part of queue) {
  const before = capacity.at(-1);
  capacity.push({
    inspected: part.risk_rank,
    expected_found: (before?.expected_found ?? 0) + part.risk,
    found_at_random: 0,
    actually_found: (before?.actually_found ?? 0) + Number(part.failed),
  });
}
export const model: ModelDetail = {
  caution: CAUTION,
  model: "lightgbm",
  calibrated: true,
  commit: "0".repeat(40),
  loaded_at: "2030-06-14T09:00:00Z",
  data_sha256: "0".repeat(64),
  evidence: [
    {
      source: "validation",
      parts: 1176,
      failures: 80,
      roc_auc: { value: 0.631, low: 0.571, high: 0.691 },
    },
    {
      source: "later_windows",
      parts: 705,
      failures: 22,
      roc_auc: { value: 0.612, low: 0.468, high: 0.744 },
    },
    {
      source: "holdout",
      parts: PARTS,
      failures: FAILURES,
      roc_auc: { value: 0.533, low: 0.416, high: 0.646 },
    },
  ],
  shuffle_p: 0.005,
  holdout_results: [
    {
      model: "lightgbm",
      chosen: true,
      roc_auc: { value: 0.539, low: 0.425, high: 0.65 },
      pr_auc: { value: 0.067, low: 0.044, high: 0.107 },
      found_at_20_percent: { value: 0.167, low: 0.04, high: 0.321 },
    },
    {
      model: "no_skill",
      chosen: false,
      roc_auc: { value: 0.5, low: 0.5, high: 0.5 },
      pr_auc: { value: 0.061, low: 0.038, high: 0.084 },
      found_at_20_percent: { value: 0.2, low: 0.2, high: 0.2 },
    },
  ],
  calibration: [0.02, 0.03, 0.04, 0.05, 0.09].map((predicted) => ({
    parts: 78,
    failures: 5,
    predicted,
    rate: 0.064,
    low: 0.028,
    high: 0.141,
  })),
  drivers: [
    { signal: "S060", median_rank: 1, folds_in_top_10: 10 },
    { signal: "S001", median_rank: 4, folds_in_top_10: 10 },
  ],
  driver_folds: 10,
  drivers_ever: 31,
  health: [
    {
      scored_by: "holdout",
      parts: PARTS,
      failures: FAILURES,
      predicted_rate: 0.046,
      actual_rate: FAILURES / PARTS,
      roc_auc: 0.539,
      roc_auc_low: 0.425,
      roc_auc_high: 0.65,
    },
  ],
  capacity,
};

function simulate(assumptions: SimulationRequest): SimulationResponse {
  const at = (found: number) => savingAt(assumptions, found);
  const cost = -at(0);
  const gain = at(1) + cost;
  return {
    caution: CAUTION,
    simulated: true,
    assumptions,
    recall: { value: 0.167, low: 0.04, high: 0.321 },
    saving: { value: at(0.167), low: at(0.04), high: at(0.321) },
    saving_with_random_inspection: at(assumptions.inspected_share),
    break_even_recall: gain > 0 && cost <= gain ? cost / gain : null,
  };
}

function partPage(query: URLSearchParams): PartPage {
  const [limit, offset] = [Number(query.get("limit")), Number(query.get("offset"))];
  const shown = query.get("show_results") === "true";
  return {
    caution: CAUTION,
    total: PARTS,
    items: queue
      .slice(offset, offset + limit)
      .map((part) => ({ ...part, failed: shown ? part.failed : null })),
  };
}

function partDetail(id: number): PartDetail | undefined {
  const score = queue.find((part) => part.part_id === id) ?? null;
  if (!score && id !== UNSCORED) return undefined;
  return {
    caution: CAUTION,
    part_id: id,
    tested_at: score?.tested_at ?? "2030-03-04T08:30:00",
    failed: score?.failed ?? false,
    period: score ? 7 : 0,
    score,
    reasons: score
      ? ["S060", "S001", "S206"].map((signal, index) => ({
          position: index + 1,
          signal,
          contribution: [0.31, -0.2, 0.1][index] ?? 0,
        }))
      : [],
    reasons_scale: "log-odds",
    fingerprint: PART_A.map(({ signal, value }) => ({ signal, value, deviation: value })),
  };
}

const problem = (status: number, message: string) => ({
  status,
  json: { error: { code: "not_found", message, details: [] } },
});

/** Catches every request, so that no test can quietly rely on a real API that happens to run. */
export async function fakeApi(page: Page) {
  let scenarios: ScenarioResponse[] = [];
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api", "");
    const [, id] = /^\/parts\/(\d+)$/.exec(path) ?? [];
    const [, shiftPeriod] = /^\/periods\/(\d+)\/shifts$/.exec(path) ?? [];
    const [, name] = /^\/signals\/(S\d{3})$/.exec(path) ?? [];
    if (path === "/ready") return route.fulfill({ json: { status: "ready" } });
    if (path === "/overview") return route.fulfill({ json: overview });
    if (path === "/drift") return route.fulfill({ json: drift });
    if (shiftPeriod) return route.fulfill({ json: shiftsOf(Number(shiftPeriod)) });
    if (path === "/simulate")
      return route.fulfill({ json: simulate(route.request().postDataJSON() as SimulationRequest) });
    if (path === "/scenarios" && route.request().method() === "POST") {
      const asked = route.request().postDataJSON() as ScenarioRequest;
      if (scenarios.some((s) => s.name === asked.name))
        return route.fulfill(problem(409, `A scenario named '${asked.name}' already exists.`));
      const saved = { ...asked, id: scenarios.length + 1, created_at: "2030-06-14T09:00:00Z" };
      scenarios = [saved, ...scenarios];
      return route.fulfill({ status: 201, json: saved });
    }
    if (path.startsWith("/scenarios/")) {
      scenarios = scenarios.filter((s) => `/scenarios/${s.id}` !== path);
      return route.fulfill({ status: 204 });
    }
    if (path === "/scenarios") return route.fulfill({ json: scenarios });
    if (path === "/model") return route.fulfill({ json: model });
    if (path === "/parts") return route.fulfill({ json: partPage(url.searchParams) });
    if (id) {
      const part = partDetail(Number(id));
      return route.fulfill(part ? { json: part } : problem(404, `There is no part ${id}.`));
    }
    if (path === "/signals")
      return route.fulfill({
        json: { links_check: links, total: 590, items: signals } satisfies SignalPage,
      });
    const found = name ? detail(name) : undefined;
    return route.fulfill(found ? { json: found } : problem(404, `Nothing at ${path}.`));
  });
}
