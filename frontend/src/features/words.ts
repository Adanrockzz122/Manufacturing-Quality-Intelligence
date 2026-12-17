/** Sentences built from results. Kept together so that the wording rules in docs/PROJECT_SPEC.md
 * are easy to check: association, never cause. */

import type { PeriodRate, Signal } from "../api/client";
import type { Steps } from "../strip/layout";
import { fixed, percent } from "../lib/format";

export function headline(periods: readonly PeriodRate[]): string {
  const rates = periods.map((p) => p.rate);
  const latest = periods.at(-1);
  if (!latest) return "";
  return (
    `Between ${percent(Math.min(...rates))} and ${percent(Math.max(...rates))} of parts failed, ` +
    `depending on the period. In the latest it was ${percent(latest.rate)}, ` +
    `with a 95% interval of ${percent(latest.low)} to ${percent(latest.high)}.`
  );
}

/** The first step is where a shift becomes material, so every coloured tick is a shifted signal. */
export const shiftSteps = (threshold: number): Steps => [threshold, 0.5, 1, 2];

export const describeShift = (threshold: number) => (index: number) =>
  index > threshold
    ? `shifted, index ${fixed(index, 2)}`
    : `did not shift, index ${fixed(index, 2)}`;

/** For distance from 0.5, where passed and failed parts look the same. A link is either clear or
 * not, so clear ones all get one colour, and height shows the size. */
export const LINK_STEPS: Steps = [0, 0, 0, 0.16];

export function describeLink({ effect, linked }: Pick<Signal, "effect" | "linked">): string {
  if (effect === null) return "never changes, so it cannot be compared";
  if (!linked) return `no clear difference, AUC ${fixed(effect, 3)}`;
  return `${effect > 0.5 ? "higher" : "lower"} in failed parts, AUC ${fixed(effect, 3)}`;
}

export function describeSpread(distance: number): string {
  const size = fixed(Math.abs(distance), 1);
  if (size === "0.0") return "at the usual level";
  return `${size} ${size === "1.0" ? "spread" : "spreads"} ${distance < 0 ? "below" : "above"} usual`;
}
