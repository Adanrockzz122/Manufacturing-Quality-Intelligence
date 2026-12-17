import { expect, it } from "vitest";

import type { Evidence } from "../../api/client";
import { verdict } from "./Model";
import { precisionRecall } from "./options";

const evidence = (validation: number, holdout: number): Evidence[] => [
  {
    source: "validation",
    parts: 1,
    failures: 1,
    roc_auc: { value: 0.7, low: validation, high: 1 },
  },
  { source: "holdout", parts: 1, failures: 1, roc_auc: { value: 0.7, low: holdout, high: 1 } },
];

it("lets only the intervals decide what is claimed", () => {
  expect(verdict(evidence(0.57, 0.42))).toContain("could not be shown again");
  expect(verdict(evidence(0.57, 0.51))).toContain("again on later production");
  expect(verdict(evidence(0.49, 0.6))).toContain("not shown to rank failures better than chance");
  expect(verdict([])).toContain("not shown");
});

it("reads precision and recall off the ranking", () => {
  const points = precisionRecall(
    [0, 1, 1, 2].map((actually_found, index) => ({
      inspected: index + 1,
      expected_found: 0,
      found_at_random: 0,
      actually_found,
    })),
  );
  expect(points.map((p) => p.recall)).toEqual([0, 0.5, 0.5, 1]);
  expect(points.map((p) => p.precision)).toEqual([0, 0.5, 1 / 3, 0.5]);
});
