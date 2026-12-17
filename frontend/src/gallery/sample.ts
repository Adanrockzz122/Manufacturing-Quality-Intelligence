/** Made-up data for the design gallery. It is shaped like SECOM, but none of it is SECOM. */

import type { Caution, PeriodRate, Shift } from "../api/client";
import type { StripSignal } from "../strip/SignalStrip";

const COUNT = 590;

/** Small seeded generator, so that the gallery looks the same every time. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(next: () => number) {
  return Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
}

const name = (index: number) => `S${String(index + 1).padStart(3, "0")}`;

export interface SampleSignal {
  signal: string;
  shift: number;
  effect: number | null;
  missing: number;
}

const next = random(7);
export const SIGNALS: readonly SampleSignal[] = Array.from({ length: COUNT }, (_, index) => {
  const burst = next() < 0.07 ? 0.2 + next() * 0.6 : 0;
  const constant = next() < 0.12;
  return {
    signal: name(index),
    shift: constant ? 0 : Math.abs(normal(next)) * 0.07 + burst,
    effect: constant ? null : 0.5 + normal(next) * 0.04,
    missing: next() < 0.06 ? 0.4 + next() * 0.5 : next() * 0.01,
  };
});

export const PROCESS: readonly StripSignal[] = SIGNALS.map(({ signal, shift }) => ({
  signal,
  value: shift,
}));

function fingerprint(seed: number): readonly StripSignal[] {
  const draw = random(seed);
  return SIGNALS.map(({ signal, missing }) => {
    const value = normal(draw) * (draw() < 0.06 ? 3.2 : 0.8);
    return { signal, value: draw() < missing ? null : value };
  });
}
export const PART_A = fingerprint(11);
export const PART_B = fingerprint(23);

const RATES: [string, string, number, number, number, number][] = [
  ["2030-03-04", "2030-03-17", 26, 0.133, 0.092, 0.187],
  ["2030-03-17", "2030-03-30", 21, 0.107, 0.071, 0.158],
  ["2030-03-30", "2030-04-11", 11, 0.056, 0.032, 0.098],
  ["2030-04-11", "2030-04-24", 6, 0.031, 0.014, 0.065],
  ["2030-04-24", "2030-05-06", 8, 0.041, 0.021, 0.078],
  ["2030-05-06", "2030-05-19", 18, 0.092, 0.059, 0.141],
  ["2030-05-19", "2030-06-01", 9, 0.046, 0.024, 0.085],
  ["2030-06-01", "2030-06-13", 5, 0.026, 0.011, 0.058],
];
export const PERIODS: readonly PeriodRate[] = RATES.map(
  ([start, end, failures, rate, low, high], period) => ({
    period,
    start,
    end,
    parts: 196,
    failures,
    rate,
    low,
    high,
  }),
);

export const SHIFTS: readonly Shift[] = [188, 131, 160, 221, 174, 246, 139].map(
  (shifted, index) => ({
    period: index + 1,
    parts: 196,
    shifted,
    compared: 574,
    worst: ["S412", "S077", "S268"],
  }),
);

/** The one real result shown in the gallery: docs/MODEL_CARD.md. */
export const CAUTION: Caution = {
  message:
    "Experimental. On parts it had never seen, the model was not shown to do better than chance.",
  holdout_roc_auc: { value: 0.539, low: 0.425, high: 0.65 },
};
