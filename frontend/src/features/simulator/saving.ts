import type { SimulationRequest } from "../../api/client";

/** The same sum as `mqi.analytics.simulate`, for drawing the line between its results.
 * tests/simulator_cases.json checks both against each other. */
export function savingAt(policy: SimulationRequest, reached: number): number {
  const { caught_share = 1, false_alarm_share = 0, false_alarm_cost = 0 } = policy;
  const failures = policy.parts * policy.failure_rate;
  const gain = policy.escaped_failure_cost - policy.found_failure_cost;
  const alarm = false_alarm_share * false_alarm_cost;
  const fixed = policy.parts * policy.inspected_share * (policy.inspection_cost + alarm);
  return reached * failures * (caught_share * gain + alarm) - fixed;
}
