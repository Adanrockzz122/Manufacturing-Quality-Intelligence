import type { Page } from "@playwright/test";

import type {
  About,
  CapacityPoint,
  DataQuality,
  Drift,
  DriftMap,
  Events,
  FailureMonitor,
  Families,
  LinksCheck,
  Me,
  Measurement,
  ModelDetail,
  Onset,
  Onsets,
  Overview,
  PartDetail,
  PartList,
  PartPage,
  PeriodShifts,
  Progress,
  Record as StoredRecord,
  Reproduction,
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
import recordedAnswers from "./recorded.json" with { type: "json" };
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
        readings_index: value,
        readings_shifted: value === null ? null : value > THRESHOLD && index % 9 !== 0,
        measuring_changed: value === null ? null : index % 9 === 0,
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
  weeks: PERIODS.map((p) => ({ ...p, week: p.start })),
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
      readings_shifted: shift?.readings_shifted ?? null,
      measuring_changed: shift?.measuring_changed ?? null,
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

function partDetail(id: number, usual: "before" | "whole"): PartDetail | undefined {
  const score = queue.find((part) => part.part_id === id) ?? null;
  if (!score && id !== UNSCORED) return undefined;
  return {
    caution: CAUTION,
    usual,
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

const progress: Progress = { step: 0, steps: 0, title: "Ready", done: true, failed: false };
const about: About = {
  version: "0.0.0",
  commit: "0".repeat(40),
  data_sha256: "0".repeat(64),
  parts: 1568,
  credit: "",
};
const driftMap: DriftMap = {
  threshold: THRESHOLD,
  signals: SIGNALS.map(({ signal }, at) => {
    const cells = PERIODS.map(({ period }) => shiftsOf(period).signals[at]);
    return {
      signal,
      median: cells.map((_, period) => Math.sin(at + period)),
      missing: cells.map((c) => c?.missing ?? 0),
      shift_index: cells.map((c) => c?.shift_index ?? null),
      shifted: cells.map((c) => c?.shifted ?? false),
      readings_shifted: cells.map((c) => c?.readings_shifted ?? false),
      measuring_changed: cells.map((c) => c?.measuring_changed ?? false),
    };
  }),
};
const families: Families = {
  families: SIGNALS.slice(0, 120).map(({ signal }, index) => ({
    family: index + 1,
    signals: index === 0 ? [signal, "S300", "S301"] : [signal],
    representative: signal,
    likeness: index === 0 ? 0.93 : 1,
    stability: 1,
  })),
  twins: { [LINKED]: ["S300", "S301"] },
  likeness: { [LINKED]: [0.21, 0.08] },
};
const onset: Onset = {
  part: 301,
  part_low: 290,
  part_high: 330,
  date: "2030-04-23T00:00:00",
  date_low: "2030-04-21T00:00:00",
  date_high: "2030-04-28T00:00:00",
  p: 0.005,
  gradual: false,
  before: 1.5,
  after: 2.5,
};
const onsets: Onsets = {
  compared: 474,
  max_p: 0.01,
  signals: [LINKED, "S300", "S301", "S100"].map((signal) => ({ signal, changes: [onset] })),
  plans: [
    {
      signals: ["S073", "S074"],
      missing: 0.5,
      changes: [{ ...onset, before: 0.8, after: 0.1 }],
    },
    { signals: ["S110"], missing: 0.2, changes: [] },
  ],
};
const events: Events = {
  changes: 40,
  reach: 14,
  events: [
    {
      event: 1,
      part: 301,
      part_first: 290,
      part_last: 310,
      date: onset.date,
      date_first: onset.date_low,
      date_last: onset.date_high,
      families: 20,
      limit: 12,
      readings: [LINKED, "S300", "S301", "S100"],
      measuring: ["S073", "S074"],
    },
  ],
  dates: Array.from({ length: 40 }, (_, index) => ({
    part: index < 20 ? 290 + index : index * 30,
    kind: "readings" as const,
    signals: 1 + (index % 3),
  })),
  states: {
    run: 28,
    states: 2,
    agreement: [2, 3, 4, 5, 6].map((states) => ({ states, agreement: states === 2 ? 1 : 0.5 })),
    runs: [0, 1].map((state) => ({
      start_part: 1 + state * 784,
      end_part: 784 + state * 784,
      start: PERIODS[state * 4]?.start ?? "",
      end: PERIODS[3 + state * 4]?.end ?? "",
      state,
    })),
  },
};
const failureMonitor: FailureMonitor = {
  window: 100,
  rates: Array.from({ length: 60 }, (_, index) => ({
    part: 100 + index * 20,
    date: new Date(Date.parse("2030-03-20T00:00:00Z") + index * 8.64e7).toISOString().slice(0, 19),
    rate: index < 25 ? 0.14 : 0.04,
    low: index < 25 ? 0.09 : 0.02,
    high: index < 25 ? 0.2 : 0.09,
  })),
  changes: [
    {
      ...onset,
      before: 0.14,
      after: 0.04,
      before_interval: [0.11, 0.18],
      after_interval: [0.03, 0.06],
    },
  ],
  reference_parts: 196,
  reference_rate: 0.14,
  quiet: 1000,
  ratio: 2,
  alarms: [{ direction: "down", part: 340, date: "2030-04-30T00:00:00", usual: 0.14 }],
};
const dataQuality: DataQuality = {
  parts: 1568,
  signals: 590,
  missing_share: 0.045,
  ok: true,
  findings: [
    {
      severity: "warning",
      rule: "constant signals",
      message: "40 signal(s) never change",
      affected: SIGNALS.slice(0, 40).map((s) => s.signal),
    },
    { severity: "warning", rule: "sparse parts", message: "1 part(s)", affected: ["part 12"] },
  ],
  gaps: [{ start: "2030-04-01T08:00:00", end: "2030-04-03T08:00:00", hours: 48, next_part: 200 }],
  days: PERIODS.map((p) => ({ day: p.start.slice(0, 10), parts: p.parts })),
};

function allParts(query: URLSearchParams): PartList {
  const [limit, offset] = [Number(query.get("limit")), Number(query.get("offset"))];
  const result = query.get("result") ?? "all";
  const every = Array.from({ length: 1568 }, (_, index) => ({
    part_id: index + 1,
    tested_at: "2030-03-04T08:30:00",
    period: Math.floor(index / 196),
    measured: 560,
    far_signals: index < 196 ? null : index % 30,
    failed: index % 15 === 0,
  })).filter((p) => result === "all" || p.failed === (result === "failed"));
  const shown = query.get("show_results") === "true" || result !== "all";
  return {
    total: every.length,
    items: every
      .slice(offset, offset + limit)
      .map((p) => ({ ...p, failed: shown ? p.failed : null })),
  };
}

const STAMP = {
  version: 1,
  by: "",
  created_at: "2030-06-14T09:00:00Z",
  updated_at: "2030-06-14T09:00:00Z",
};
const EDITION: Omit<StoredRecord, keyof typeof STAMP | "id" | "title"> = {
  kind: "edition",
  about: "period:7",
  status: "closed",
  content: {
    kind: "edition",
    period: 7,
    version: "0.0.0",
    data_sha256: "0".repeat(64),
    changed: ["This is the first edition."],
    sections: [
      {
        key: "failures",
        title: "Failures",
        lines: ["4 of 196 parts failed."],
        table: { head: ["Period", "Parts"], rows: [["Period 1", "196"]] },
      },
      { key: "limits", title: "Limits", lines: ["A shift is not a fault."], table: null },
    ],
  },
};

const running = {
  name: "events",
  title: "",
  about: "",
  state: "running",
  detail: "",
} satisfies Reproduction;
/** Made by scripts/record_answers.py from synthetic data. */
const recorded = recordedAnswers as Record<string, unknown>;
/** An answer for the same address with other settings, if there is none for these. */
const nearest = (asked: string) => {
  const plain = (address = "") =>
    (address.split("?")[0] ?? "").replace(/^(\/pairs|\/parts)\/\d+/, "$1");
  return Object.keys(recorded).find((key) => plain(key) === plain(asked)) ?? "";
};

const problem = (status: number, message: string) => ({
  status,
  json: { error: { code: "not_found", message, details: [] } },
});

/** Catches every request, so that no test can quietly rely on a real API that happens to run. */
export async function fakeApi(page: Page) {
  let scenarios: ScenarioResponse[] = [];
  let records: StoredRecord[] = [];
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
    if (path.endsWith("/similar")) return route.fulfill({ json: [] });
    if (path === "/datasets" && route.request().method() === "GET")
      return route.fulfill({ json: [] });
    if (path === "/factory/runs") return route.fulfill({ json: [] });
    if (path === "/fleet")
      return route.fulfill({ json: { lines: [], overall: 0, events: [], budget: 1, private: [] } });
    // Made for the fake queue's own parts, which the recorded run does not have.
    if (path === "/uncertainty")
      return route.fulfill({
        json: {
          refits: 40,
          parts: queue.map((p) => ({
            part: p.part_id,
            rank_low: Math.max(1, p.risk_rank - 30),
            rank_middle: p.risk_rank,
            rank_high: Math.min(PARTS, p.risk_rank + 120),
            risk_low: p.risk / 2,
            risk_high: p.risk * 2,
          })),
        },
      });
    if (path === "/decline")
      return route.fulfill({
        json: {
          rate: 0.05,
          groups: [],
          parts: queue.map((p) => ({
            part: p.part_id,
            distance: p.risk_rank % 10 === 3 ? 1.5 : 0.5,
            declined: p.risk_rank % 10 === 3,
          })),
        },
      });
    const asked = path + url.search;
    const answer = recorded[asked] ?? recorded[nearest(asked)];
    if (path === "/me")
      return route.fulfill({ json: { sign_in: false, name: null, role: null } satisfies Me });
    if (path === "/records" && route.request().method() === "POST") {
      const body = route.request().postDataJSON() as StoredRecord;
      const saved = { ...body, ...STAMP, id: records.length + 1, kind: body.content.kind };
      records = [{ ...saved, about: body.about ?? null }, ...records];
      return route.fulfill({ status: 201, json: records[0] });
    }
    if (path === "/editions") {
      const { period } = route.request().postDataJSON() as { period: number };
      const made = {
        ...EDITION,
        ...STAMP,
        id: records.length + 1,
        title: `Period ${period + 1} report`,
      };
      records = [made, ...records];
      return route.fulfill({ status: 201, json: made });
    }
    const [, recordId, rest] = /^\/records\/(\d+)(\/history)?$/.exec(path) ?? [];
    if (recordId) {
      const row = records.find((r) => r.id === Number(recordId));
      if (!row) return route.fulfill(problem(404, `There is no record ${recordId}.`));
      if (rest) return route.fulfill({ json: [] });
      if (route.request().method() === "DELETE") {
        records = records.filter((r) => r !== row);
        return route.fulfill({ status: 204 });
      }
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON() as StoredRecord;
        Object.assign(row, body, { version: row.version + 1 });
      }
      return route.fulfill({ json: row });
    }
    if (path === "/records") {
      const asked = (name: "kind" | "about" | "status") => url.searchParams.get(name);
      return route.fulfill({
        json: records.filter((r) =>
          (["kind", "about", "status"] as const).every((n) => !asked(n) || asked(n) === r[n]),
        ),
      });
    }
    if (path === "/challenge") {
      const { claim } = route.request().postDataJSON() as { claim: string };
      return route.fulfill({ json: recorded[`/challenge#${claim}`] });
    }
    if (path.startsWith("/reproductions/")) return route.fulfill({ status: 202, json: running });
    if (answer !== undefined) return route.fulfill({ json: answer });
    if (path === "/events") return route.fulfill({ json: events });
    if (path === "/events/1") return route.fulfill({ json: events.events[0] });
    if (path === "/onsets") return route.fulfill({ json: onsets });
    if (path.startsWith("/onsets/")) {
      const signal = path.slice(8);
      const found = onsets.signals.find((s) => s.signal === signal);
      return route.fulfill({ json: found ?? { signal, changes: [] } });
    }
    if (path === "/failure-monitor") return route.fulfill({ json: failureMonitor });
    if (path === "/about") return route.fulfill({ json: about });
    if (path === "/progress") return route.fulfill({ json: progress });
    if (path === "/drift-map") return route.fulfill({ json: driftMap });
    if (path === "/data-quality") return route.fulfill({ json: dataQuality });
    if (path === "/families") return route.fulfill({ json: families });
    if (path === "/all-parts") return route.fulfill({ json: allParts(url.searchParams) });
    if (path.startsWith("/capacity/")) return route.fulfill({ json: capacity });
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
      const part = partDetail(
        Number(id),
        url.searchParams.get("usual") === "whole" ? "whole" : "before",
      );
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
