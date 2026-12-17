import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";

import type { Evidence, Interval, ModelDetail } from "../../api/client";
import { modelOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { count, fixed, percent } from "../../lib/format";
import { HoldoutResult } from "../../ui/HoldoutResult";
import { Experimental, Term } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import {
  calibrationOption,
  evidenceOption,
  healthOption,
  precisionOption,
  precisionRecall,
  SCORERS,
  SOURCES,
} from "./options";

export function Model() {
  const query = useQuery(modelOptions());
  return (
    <>
      <PageHeader title="Model" badge={<Experimental />}>
        {query.data ? verdict(query.data.evidence) : "Can I trust this model, and is it drifting?"}
      </PageHeader>
      <Result query={query} what="the model" height={1200}>
        {(model) => <Loaded model={model} />}
      </Result>
    </>
  );
}

/** Says what the evidence shows, from the numbers, so the words cannot drift from them. */
export function verdict(evidence: readonly Evidence[]): string {
  const beats = (source: Evidence["source"]) =>
    (evidence.find((e) => e.source === source)?.roc_auc.low ?? 0) > 0.5;
  if (!beats("validation")) return "It was not shown to rank failures better than chance.";
  return beats("holdout")
    ? "It ranked failures better than chance in development, and again on later production."
    : "It ranked failures better than chance in development. On later production, that could not be shown again.";
}

const NAMES: Record<string, string> = {
  lightgbm: "LightGBM",
  random_forest: "Random forest",
  logistic_regression: "Logistic regression",
  time_only: "Date only",
  no_skill: "No skill",
};
const named = (model: string) => NAMES[model] ?? model;
const range = ({ value, low, high }: Interval) =>
  fixed(low, 3) === fixed(high, 3)
    ? fixed(value, 3)
    : `${fixed(value, 3)} (${fixed(low, 3)} to ${fixed(high, 3)})`;
const shares = ({ value, low, high }: Interval) =>
  percent(low) === percent(high)
    ? percent(value)
    : `${percent(value)} (${percent(low)} to ${percent(high)})`;

function Loaded({ model }: { model: ModelDetail }) {
  const { evidence, health, calibration, capacity } = model;
  const options = useMemo(
    () => ({
      evidence: evidenceOption(evidence),
      health: healthOption(health),
      calibration: calibrationOption(calibration),
      precision: precisionOption(capacity),
    }),
    [evidence, health, calibration, capacity],
  );
  const failures = capacity.at(-1)?.actually_found ?? 0;

  return (
    <>
      <HoldoutResult caution={model.caution} />
      <div className="mt-10">
        <Section title="Did the skill last?">
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[3fr_2fr]">
            <Chart
              title="ROC-AUC within time periods"
              summary={evidence
                .map((e) => `${SOURCES[e.source]}: ${range(e.roc_auc)}`)
                .join(". ")
                .concat(". Chance is 0.5.")}
              height={190}
              option={options.evidence}
              table={
                <SimpleTable
                  head={["Tested on", "Parts", "Failures", "ROC-AUC"]}
                  rows={evidence.map((e) => [
                    SOURCES[e.source],
                    count(e.parts),
                    count(e.failures),
                    range(e.roc_auc),
                  ])}
                />
              }
            />
            <Notes>
              <p>
                In development, parts were shuffled, so the model could learn from parts made just
                before and just after those it was tested on. A real line only ever has the past.
              </p>
              <p>
                The later tests use earlier parts to judge later ones. They hold few failures, so
                their intervals are wide: they cannot prove the model useless either.
              </p>
              <p>
                Before it was calibrated, the model was also tested with its signals shuffled
                between parts. A result as good as the real one had probability{" "}
                {fixed(model.shuffle_p, 3)}.
              </p>
            </Notes>
          </div>
        </Section>
      </div>

      <Section title="Are the scores real probabilities?">
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
          <div>
            <Chart
              title="Predicted and actual failure rates"
              summary={health
                .map(
                  (h) =>
                    `${SCORERS[h.scored_by] ?? h.scored_by}: ${percent(h.predicted_rate)} predicted, ${percent(h.actual_rate)} failed`,
                )
                .join(". ")
                .concat(".")}
              height={240}
              option={options.health}
              table={
                <SimpleTable
                  head={["Tested on", "Predicted", "Failed", "ROC-AUC"]}
                  rows={health.map((h) => [
                    SCORERS[h.scored_by] ?? h.scored_by,
                    percent(h.predicted_rate),
                    percent(h.actual_rate),
                    range({ value: h.roc_auc, low: h.roc_auc_low, high: h.roc_auc_high }),
                  ])}
                />
              }
            />
            <Caption>
              Left bars: predicted. Right bars: what testing found. The model carries the failure
              rate of the past forward, and the rate kept moving.
            </Caption>
          </div>
          <div>
            <Chart
              title="Calibration on the holdout"
              summary={calibration
                .map((g) => `${percent(g.predicted)} predicted, ${percent(g.rate)} failed`)
                .join(". ")
                .concat(".")}
              height={240}
              option={options.calibration}
              table={
                <SimpleTable
                  head={["Predicted", "Failed", "95% interval", "Parts"]}
                  rows={calibration.map((g) => [
                    percent(g.predicted),
                    percent(g.rate),
                    `${percent(g.low)} to ${percent(g.high)}`,
                    count(g.parts),
                  ])}
                />
              }
            />
            <Caption>
              Across: predicted. Up: actual. Parts in {calibration.length} equal groups, from lowest
              to highest score. Good scores would climb along the dashed line.
            </Caption>
          </div>
        </div>
      </Section>

      <Section title="Every model on the holdout">
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[3fr_2fr]">
          <div className="min-w-0">
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Every model">
              <SimpleTable
                head={["Model", "ROC-AUC", "PR-AUC", "Failures found at 20%"]}
                rows={model.holdout_results.map((r) => [
                  r.chosen ? (
                    <strong className="font-semibold">{named(r.model)}, chosen</strong>
                  ) : (
                    named(r.model)
                  ),
                  range(r.roc_auc),
                  range(r.pr_auc),
                  shares(r.found_at_20_percent),
                ])}
              />
            </div>
            <p className="mt-4 max-w-prose text-sm text-muted">
              The model was chosen in development, by rules written down first. If another one
              scores higher here, it is still not adopted: picking a model by its final test would
              make the test meaningless.
            </p>
          </div>
          <div>
            <Chart
              title="Precision and recall on the holdout"
              summary={precisionSummary(model)}
              height={240}
              option={options.precision}
              table={
                <SimpleTable
                  head={["Riskiest parts", "Failures found", "Share that failed"]}
                  rows={precisionRecall(capacity)
                    .filter((p) => p.inspected % 40 === 0)
                    .map((p) => [count(p.inspected), percent(p.recall), percent(p.precision)])}
                />
              }
            />
            <Caption>
              Across: share of the {count(failures)} failures found. Up: share of the inspected
              parts that failed. The{" "}
              <Link to="/queue" className={LINK}>
                inspection queue
              </Link>{" "}
              lets you try each cut-off.
            </Caption>
          </div>
        </div>
      </Section>

      <Section title="What drives the scores">
        <p className="mb-4 max-w-prose text-sm text-muted">
          The model was fitted {count(model.driver_folds)} times on different parts. Only signals
          that keep their place can be called important: {count(model.drivers_ever)} made the top
          ten at least once. This describes the model, not what causes failures.
        </p>
        <div className="max-w-2xl">
          <SimpleTable
            head={["Signal", "In the top ten", "Median rank"]}
            rows={model.drivers.slice(0, 10).map((d) => [
              <Link
                key="link"
                to="/signals"
                search={{ signal: d.signal, measure: "link" }}
                hash="signal"
                className={`font-mono ${LINK}`}
              >
                {d.signal}
              </Link>,
              `${count(d.folds_in_top_10)} of ${count(model.driver_folds)} times`,
              fixed(d.median_rank, 1),
            ])}
          />
        </div>
      </Section>

      <Section title="Limits">
        <ul className="max-w-prose list-disc space-y-2 pl-5 text-sm">
          <li>It was built on one semiconductor line in 2008. Nothing here transfers elsewhere.</li>
          <li>
            The holdout has been used. No change to the model can be confirmed on this data again.
          </li>
          <li>It is a demonstration of method, not a tool for real inspection decisions.</li>
        </ul>
        <p className="mt-4 text-xs text-muted">
          {named(model.model)}
          {model.calibrated && (
            <>
              ,{" "}
              <Term meaning="Adjusted so that scores can be read as probabilities, at least on parts like those it learned from.">
                calibrated
              </Term>
            </>
          )}
          . Scored at commit <span className="font-mono">{model.commit.slice(0, 7)}</span> on data{" "}
          <span className="font-mono">{model.data_sha256.slice(0, 8)}</span>.
        </p>
      </Section>
    </>
  );
}

function precisionSummary({ capacity }: ModelDetail) {
  const points = precisionRecall(capacity);
  const fifth = points[Math.max(0, Math.floor(points.length * 0.2) - 1)];
  const all = points.at(-1);
  return fifth && all
    ? `Among the ${count(fifth.inspected)} riskiest parts, ${percent(fifth.precision)} failed, against ${percent(all.precision)} of all parts.`
    : "There are no parts to rank.";
}

const Notes = ({ children }: { children: ReactNode }) => (
  <div className="space-y-3 text-sm text-muted">{children}</div>
);
const Caption = ({ children }: { children: ReactNode }) => (
  <p className="mt-2 text-xs text-muted">{children}</p>
);
