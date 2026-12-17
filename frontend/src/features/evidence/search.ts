/** Address state of the evidence screens. The router reads this file: no charts here. */
import { between, one, signalFrom, whole } from "../../lib/read";

export const STATUSES = ["held", "failed", "unclear", "explored"] as const;
export interface EvidenceSearch {
  status?: (typeof STATUSES)[number];
}
export const readEvidenceSearch = (raw: Record<string, unknown>): EvidenceSearch => ({
  status: STATUSES.find((status) => status === raw.status),
});

export interface ChallengeSearch {
  signal: string;
  claim: "differs" | "shifted";
  /** Counted from one, as everywhere on screen. */
  period: number;
}
export const readChallengeSearch = (raw: Record<string, unknown>): ChallengeSearch => ({
  signal: signalFrom(raw.signal) ?? "S060",
  claim: one(raw.claim, ["differs", "shifted"] as const, "differs"),
  period: whole(raw.period, 2, 99, 4),
});
export const CHALLENGE_DEFAULTS = readChallengeSearch({});

export interface PlanSearch {
  auc: number;
  /** Percentage of parts that fail. */
  rate: number;
  likeness: number;
}
export const readPlanSearch = (raw: Record<string, unknown>): PlanSearch => ({
  auc: between(raw.auc, 0.53, 0.9, 0.6),
  rate: between(raw.rate, 0.5, 30, 6.6),
  likeness: between(raw.likeness, 1, 5, 1),
});
export const PLAN_DEFAULTS = readPlanSearch({});

export interface LessonSearch {
  draw: number;
  step: number;
}
export const readLessonSearch = (raw: Record<string, unknown>): LessonSearch => ({
  draw: whole(raw.draw, 0, 10_000, 0),
  step: whole(raw.step, 1, 4, 1),
});
export const LESSON_DEFAULTS = readLessonSearch({});

export const FAULTS = ["step", "slope", "noise", "stuck"] as const;
/** The sizes that were compared, smallest first. The same as in mqi.analytics.faults. */
export const SIZES: Record<(typeof FAULTS)[number], readonly [number, number, number, number]> = {
  step: [0.25, 0.5, 1, 2],
  slope: [0.5, 1, 2, 4],
  noise: [1.25, 1.5, 2, 3],
  stuck: [0.1, 0.25, 0.5, 1],
};
export interface LabSearch {
  signal: string;
  fault: (typeof FAULTS)[number];
  size: number;
  at: number;
  draw: number;
}
export function readLabSearch(raw: Record<string, unknown>): LabSearch {
  const fault = one(raw.fault, FAULTS, "step");
  return {
    signal: signalFrom(raw.signal) ?? "S060",
    fault,
    size: one(raw.size, SIZES[fault], SIZES[fault][2]),
    at: whole(raw.at, 100, 700, 400),
    draw: whole(raw.draw, 0, 10_000, 0),
  };
}
export const LAB_DEFAULTS = readLabSearch({});

export interface WholeSearch {
  against?: "first";
}
export const readWholeSearch = (raw: Record<string, unknown>): WholeSearch => ({
  against: raw.against === "first" ? "first" : undefined,
});
