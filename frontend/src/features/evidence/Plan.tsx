import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";

import type { Power } from "../../api/client";
import { powerOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { linesOption } from "../../charts/lines";
import { count, fixed, percent } from "../../lib/format";
import { RangeField } from "../../ui/filters";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import type { PlanSearch } from "./search";

const route = getRouteApi("/plan");

export function Plan() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<PlanSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const query = useQuery({
    ...powerOptions({
      query: { auc: search.auc, failure_rate: search.rate / 100, likeness: search.likeness },
    }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="How much data would settle it?">
        &ldquo;Inconclusive&rdquo; is an answer about the data, not about the process. Here is what
        it would take to do better.
      </PageHeader>
      <Section title="What are you hoping to confirm?">
        <div className="flex flex-wrap gap-x-10 gap-y-5">
          <RangeField
            label="How well parts can be ranked (AUC)"
            min={0.53}
            max={0.9}
            step={0.01}
            value={search.auc}
            onChange={(auc) => {
              set({ auc: Number(auc.toFixed(2)) });
            }}
            format={(v) => fixed(v, 2)}
          />
          <RangeField
            label="Parts that fail"
            min={0.5}
            max={30}
            step={0.1}
            value={search.rate}
            onChange={(rate) => {
              set({ rate: Number(rate.toFixed(1)) });
            }}
            format={(v) => `${fixed(v, 1)}%`}
          />
          <RangeField
            label="Parts that count as one, because neighbours are alike"
            min={1}
            max={5}
            step={0.5}
            value={search.likeness}
            onChange={(likeness) => {
              set({ likeness });
            }}
            format={(v) => fixed(v, 1)}
          />
        </div>
      </Section>
      <Result query={query} what="the plan" height={[705, 755]}>
        {(plan) => <Loaded plan={plan} />}
      </Result>
    </>
  );
}

function Loaded({ plan }: { plan: Power }) {
  const { curve, holdout_failures: had } = plan;
  const option = useMemo(
    () =>
      linesOption(
        [{ name: "Chance of confirming it", points: curve.map((p) => [p.failures, p.chance]) }],
        {
          x: (v) => `${count(Math.round(v))} failures`,
          y: (v) => `${Math.round(v * 100)}%`,
          min: 0,
          max: 1,
          zero: true,
          marks: [
            { y: 0.8, name: "80%" },
            ...(had >= (curve[0]?.failures ?? 0) ? [{ x: had, name: "SECOM's final test" }] : []),
          ],
        },
      ),
    [curve, had],
  );
  const summary = `Confirming an AUC of ${fixed(plan.auc, 2)} takes about ${count(plan.failures_needed)} failures, which is ${count(plan.parts_needed)} parts at this failure rate.`;
  return (
    <Section title="What it takes">
      <p className="mb-2 max-w-prose text-md">{summary}</p>
      <p className="mb-6 max-w-prose text-sm text-muted">
        That gives an 80% chance that the 95% interval lies above 0.5. The result would then be
        known to within about {fixed(plan.margin, 2)} either way. SECOM&apos;s final test had{" "}
        {count(had)} failures: a {percent(plan.holdout_chance)} chance.
      </p>
      <Chart
        title="Chance of confirming it, by failures collected"
        summary={summary}
        height={280}
        option={option}
        table={
          <SimpleTable
            head={["Failures", "Parts", "Chance"]}
            rows={curve
              .filter((_, i) => i % 3 === 2)
              .map((p) => [
                count(p.failures),
                count(Math.round(p.failures / plan.failure_rate)),
                percent(p.chance),
              ])}
          />
        }
      />
      <ul className="mt-5 max-w-prose list-disc space-y-1 pl-5 text-sm text-muted">
        <li>
          Take it as a minimum. It assumes a steady failure rate, and on SECOM the rate fell by
          three quarters.
        </li>
        <li>The failures must come from parts made after the model is fixed, never from before.</li>
        <li>
          Few failures and a good result is not a shortcut: an early look that happens to be lucky
          is exactly what this guards against.
        </li>
      </ul>
    </Section>
  );
}
