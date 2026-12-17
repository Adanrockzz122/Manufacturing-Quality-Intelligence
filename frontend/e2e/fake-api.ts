import type { Page } from "@playwright/test";

import type {
  Drift,
  Measurement,
  Overview,
  PeriodShifts,
  Signal,
  SignalDetail,
  SignalPage,
  SignalPeriod,
} from "../src/api/client";
import { PERIODS, SHIFTS, SIGNALS } from "../src/gallery/sample";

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

const problem = (status: number, message: string) => ({
  status,
  json: { error: { code: "not_found", message, details: [] } },
});

/** Catches every request, so that no test can quietly rely on a real API that happens to run. */
export async function fakeApi(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api", "");
    const [, shiftPeriod] = /^\/periods\/(\d+)\/shifts$/.exec(path) ?? [];
    const [, name] = /^\/signals\/(S\d{3})$/.exec(path) ?? [];
    if (path === "/ready") return route.fulfill({ json: { status: "ready" } });
    if (path === "/overview") return route.fulfill({ json: overview });
    if (path === "/drift") return route.fulfill({ json: drift });
    if (shiftPeriod) return route.fulfill({ json: shiftsOf(Number(shiftPeriod)) });
    if (path === "/signals")
      return route.fulfill({ json: { total: 590, items: signals } satisfies SignalPage });
    const found = name ? detail(name) : undefined;
    return route.fulfill(found ? { json: found } : problem(404, `Nothing at ${path}.`));
  });
}
