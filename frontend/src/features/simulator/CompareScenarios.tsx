import { useQueries } from "@tanstack/react-query";

import { simulatePolicy, type ScenarioResponse } from "../../api/client";
import { percent } from "../../lib/format";
import { NotReal } from "../../ui/labels";
import { SimpleTable } from "../../ui/SimpleTable";
import { amount } from "./policy";

/** Saved policies side by side. Their ranges usually overlap, and then it says so. */
export function CompareScenarios({ scenarios }: { scenarios: readonly ScenarioResponse[] }) {
  const results = useQueries({
    queries: scenarios.map(({ assumptions }) => ({
      queryKey: ["simulate", assumptions],
      queryFn: async () => (await simulatePolicy({ body: assumptions, throwOnError: true })).data,
    })),
  });
  if (scenarios.length < 2)
    return (
      <p className="mt-3 text-sm text-muted">
        Tick two to four scenarios to compare their results.
      </p>
    );
  const done = results.flatMap((r) => (r.data ? [r.data] : []));
  if (done.length < scenarios.length)
    return <p className="mt-3 text-sm text-muted">Working out the results…</p>;
  const lows = done.map((r) => r.saving.low);
  const highs = done.map((r) => r.saving.high);
  const apart = Math.max(...lows) > Math.min(...highs);
  return (
    <div className="mt-6 border border-dashed border-ink p-5">
      <p className="mb-3 text-sm">
        <NotReal kind="Simulated" />{" "}
        <span className="text-muted">from the assumptions in each scenario</span>
      </p>
      <SimpleTable
        head={["Scenario", "Following the model", "Range", "Picking at random", "Must reach"]}
        rows={scenarios.map(({ name }, index) => {
          const result = done[index];
          if (!result) return [name];
          const { saving, break_even_recall: needed } = result;
          return [
            name,
            amount(saving.value),
            `${amount(saving.low)} to ${amount(saving.high)}`,
            amount(result.saving_with_random_inspection),
            needed === null ? "cannot pay off" : percent(needed),
          ];
        })}
        save={{ title: "Simulated scenarios", summary: "Simulated savings from made-up costs." }}
      />
      <p className="mt-3 max-w-prose text-sm" role="status">
        {apart
          ? "At least two of these ranges do not overlap, so the assumptions matter more than the uncertainty about the model."
          : "All of these ranges overlap, so the model's result cannot tell the policies apart."}
      </p>
    </div>
  );
}
