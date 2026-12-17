import type { SimulationRequest } from "../../api/client";

/** The same sum as `mqi.analytics.simulate`, for drawing the line between its results.
 * tests/simulator_cases.json checks both against each other. */
export function savingAt(policy: SimulationRequest, found: number): number {
  const failures = policy.parts * policy.failure_rate;
  const gain = policy.escaped_failure_cost - policy.found_failure_cost;
  return failures * found * gain - policy.parts * policy.inspected_share * policy.inspection_cost;
}
