import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { PolicyExploration, SimulationRequest } from "../../api/client";
import { explorePolicy } from "../../api/client";
import { fixed } from "../../lib/format";
import { NotReal } from "../../ui/labels";
import { Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { amount } from "./policy";

/** What each assumption is called on the form. */
const NAMES: Record<string, string> = {
  recall: "Failures the model finds",
  parts: "Parts made",
  failure_rate: "Parts that fail",
  inspection_cost: "Cost of one inspection",
  found_failure_cost: "Cost of a failure found by inspection",
  escaped_failure_cost: "Cost of a failure that escapes",
  caught_share: "Failures an inspection catches",
  false_alarm_share: "Good parts wrongly rejected",
  false_alarm_cost: "Cost of a wrong rejection",
};
const WINNER = {
  model: "Model",
  random: "Random",
  none: "None",
  unclear: "Unclear",
} as const;

const listed = new Intl.ListFormat("en-GB");

export function Explore({ policy }: { policy: SimulationRequest }) {
  const query = useQuery({
    queryKey: ["explore", policy],
    queryFn: async ({ signal }) =>
      (await explorePolicy({ body: policy, signal, throwOnError: true })).data,
    placeholderData: keepPreviousData,
  });
  return (
    <Section title="What decides it">
      <Result query={query} what="the exploration" height={[1165, 1620]}>
        {(result) => <Found result={result} />}
      </Result>
    </Section>
  );
}

function Found({ result }: { result: PolicyExploration }) {
  const { swings, steps, cells, factor } = result;
  const flips = swings.filter((s) => s.changes_sign);
  const lowest = Math.min(0, ...swings.map((s) => s.low));
  const highest = Math.max(0, ...swings.map((s) => s.high));
  const at = (value: number) => (100 * (value - lowest)) / (highest - lowest || 1);
  const grid = new Map(cells.map((c) => [`${c.x},${c.y}`, c]));
  return (
    <div className="border border-dashed border-ink p-5">
      <p className="mb-4 text-sm">
        <NotReal kind="Simulated" /> <span className="text-muted">from your assumptions</span>
      </p>
      <p className="max-w-prose" role="status">
        {flips.length === 0
          ? `No single guess, moved to a quarter or ${fixed(factor, 0)} times its value, turns a saving into a loss or back.`
          : `The answer turns on ${listed.format(flips.map((s) => (NAMES[s.assumption] ?? s.assumption).toLowerCase()))}: moved within a quarter to ${fixed(factor, 0)} times, ${flips.length === 1 ? "it changes" : "each changes"} a saving into a loss or back.`}
      </p>
      <h3 className="mt-6 mb-2 font-medium">Each guess moved on its own</h3>
      <ul className="space-y-2 text-sm">
        {swings.map((s) => (
          <li
            key={s.assumption}
            // The last column has one width for all, or each bar would have a scale of its own.
            className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[16rem_minmax(0,1fr)_13rem]"
          >
            <span>{NAMES[s.assumption] ?? s.assumption}</span>
            <span aria-hidden="true" className="relative block h-4">
              <span
                className={`absolute inset-y-1 rounded-xs ${s.changes_sign ? "bg-ink" : "bg-shift-0"}`}
                style={{ left: `${at(s.low)}%`, width: `max(2px, ${at(s.high) - at(s.low)}%)` }}
              />
              <span
                className="absolute inset-y-0 w-px bg-accent outline outline-bg"
                style={{ left: `${at(0)}%` }}
              />
            </span>
            <span className="tabular-nums sm:text-right">
              {amount(s.low)} to {amount(s.high)}
              {s.changes_sign && <strong className="font-semibold"> crosses zero</strong>}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        Each bar is the simulated saving with one guess moved and the others kept; the thin upright
        line is zero. Parts inspected is not moved: the model&apos;s finds were measured at that
        share. A guess left at zero is not moved either.
      </p>
      <h3 className="mt-8 mb-2 font-medium">Where each policy wins</h3>
      <div
        className="relative overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label="Map of costs"
      >
        <table className="text-xs tabular-nums">
          <caption className="mb-2 text-left text-sm text-muted">
            Rows: cost of a failure that escapes. Columns: cost of one inspection. Both as multiples
            of yours.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="px-1 text-left font-medium">
                Escapes, inspections
              </th>
              {steps.map((x) => (
                <th key={x} scope="col" className="px-1 font-medium">
                  ×{fixed(x, x < 1 ? 2 : 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...steps.keys()].reverse().map((y) => (
              <tr key={y}>
                <th scope="row" className="px-1 text-left font-medium">
                  ×{fixed(steps[y] ?? 1, (steps[y] ?? 1) < 1 ? 2 : 1)}
                </th>
                {steps.map((_, x) => {
                  const cell = grid.get(`${x},${y}`);
                  const yours = x === (steps.length - 1) / 2 && y === (steps.length - 1) / 2;
                  return (
                    <td
                      key={x}
                      className={`h-7 min-w-14 border border-surface px-1 text-center ${cell?.winner === "model" ? "bg-ink font-medium text-surface" : cell?.winner === "unclear" ? "bg-line" : ""} ${yours ? "outline-2 outline-accent" : ""}`}
                    >
                      {cell ? WINNER[cell.winner] : ""}
                      {yours && <span className="sr-only"> (your figures)</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 max-w-prose text-xs text-muted">
        Model: following the scores pays more than inspecting nothing or at random, even at the low
        end of what it found. Unclear: it depends where in that range it really is. The outlined
        cell holds your own figures.
      </p>
      <div className="mt-6">
        <SimpleTable
          head={["Guess", "Saving at one end", "At the other", "Crosses zero"]}
          rows={swings.map((s) => [
            NAMES[s.assumption] ?? s.assumption,
            amount(s.low),
            amount(s.high),
            s.changes_sign ? "Yes" : "No",
          ])}
          save={{ title: "What decides the policy", summary: "Simulated from your assumptions." }}
        />
      </div>
    </div>
  );
}
