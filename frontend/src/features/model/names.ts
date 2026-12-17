import type { Interval } from "../../api/client";
import { fixed } from "../../lib/format";

/** Shared by the model page and the queue. */
export const SCORERS: Record<string, string> = {
  window_1: "First later window",
  window_2: "Second later window",
  holdout: "Final holdout",
};

export const range = ({ value, low, high }: Interval) =>
  fixed(low, 3) === fixed(high, 3)
    ? fixed(value, 3)
    : `${fixed(value, 3)} (${fixed(low, 3)} to ${fixed(high, 3)})`;
