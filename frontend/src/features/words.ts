/** Sentences built from results. Kept together so that the wording rules in docs/PROJECT_SPEC.md
 * are easy to check: association, never cause. */

import type { Interval, LinksCheck, PeriodRate, Signal } from "../api/client";
import type { Steps } from "../strip/layout";
import { count, fixed, percent } from "../lib/format";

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

export type ShiftKind = "readings" | "measuring" | "both" | "unclear" | "none";

/** What changed about a shifted signal. A change only the combined index sees has no clear kind. */
export function shiftKind(shift: {
  shifted: boolean | null;
  readings_shifted: boolean | null;
  measuring_changed: boolean | null;
}): ShiftKind {
  if (!shift.shifted) return "none";
  if (shift.readings_shifted) return shift.measuring_changed ? "both" : "readings";
  return shift.measuring_changed ? "measuring" : "unclear";
}

export const KIND_NAMES: Record<ShiftKind, string> = {
  readings: "Readings",
  measuring: "Measuring",
  both: "Both",
  unclear: "Unclear",
  none: "Did not shift",
};

export function describeSpread(distance: number): string {
  const size = fixed(Math.abs(distance), 1);
  if (size === "0.0") return "at the usual level";
  return `${size} ${size === "1.0" ? "spread" : "spreads"} ${distance < 0 ? "below" : "above"} usual`;
}

/** Whether differences found in earlier parts were still there in later ones. Shown wherever
 * such differences are (D-015). */
export function linksLasted({ held, signals, parts, effect }: LinksCheck): string {
  const measured =
    `an average AUC of ${fixed(effect.value, 3)} (${fixed(effect.low, 3)} to ` +
    `${fixed(effect.high, 3)}), where 0.5 is no difference`;
  return held
    ? `The ${count(signals)} signals found first, in earlier parts, still differed in the ` +
        `${count(parts)} parts made after them: ${measured}.`
    : `This did not last. The ${count(signals)} signals found first, in earlier parts, showed no ` +
        `clear difference in the ${count(parts)} parts made after them: ${measured}. ` +
        "Read these as history, not as warning signs.";
}

/** How many shifts to expect anyway, because neighbouring parts are alike. */
export function shiftsExpected(shifted: number, { value, low, high }: Interval): string {
  const usual = `${count(Math.round(value))} (${count(Math.round(low))} to ${count(Math.round(high))})`;
  return (
    "Neighbouring parts are alike, so some shifts are always expected. Scattered stretches of " +
    `the same total length had ${usual}. ` +
    (shifted > high
      ? "This period stands out."
      : shifted < low
        ? "This period changed less than that."
        : "This period does not stand out.")
  );
}
