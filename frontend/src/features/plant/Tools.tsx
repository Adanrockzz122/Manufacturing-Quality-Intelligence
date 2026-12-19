import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import type { PlanRequest } from "../../api/client";
import {
  examineMethodMutation,
  experimentEffectsMutation,
  gaugeStudyMutation,
  lineFleetOptions,
  measureLessOptions,
  methodsOptions,
  methodsQueryKey,
  planExperimentMutation,
  processCapabilityMutation,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { linesOption } from "../../charts/lines";
import { count, day, fixed, percent } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ChoiceField, RangeField } from "../../ui/filters";
import { NotReal } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { Problem } from "../../ui/Problem";
import { TextArea, TextField } from "../../ui/field";
import { MIN_GAUGE_PARTS, numbers, numbersProblem, readFactors, readGauge } from "./parse";

const EXAMPLE_FACTORS = "Temperature 180 220\nPressure 4 6\nTime 30 45";

export function Experiments() {
  const [factorText, setFactorText] = useState(EXAMPLE_FACTORS);
  const [design, setDesign] = useState<NonNullable<PlanRequest["design"]>>("full");
  const [repeats, setRepeats] = useState(2);
  const [centres, setCentres] = useState(2);
  const [effect, setEffect] = useState(1);
  const plan = useMutation({ ...planExperimentMutation() });
  const { factors, problem } = readFactors(factorText);
  const planned = plan.variables?.body;
  return (
    <>
      <PageHeader title="Experiment planner">
        Monitoring shows what moved together. Only changing something on purpose shows what it does.
        Plan the trial here: which settings, in which order, and the chance of seeing an effect.
      </PageHeader>
      <Section title="Factors">
        <TextArea
          mono
          label="One factor on each line: its name, then its low and high setting"
          rows={5}
          value={factorText}
          onChange={setFactorText}
          problem={problem}
          hint={`${count(factors.length)} ${factors.length === 1 ? "factor" : "factors"} read. The settings are yours: this tool never suggests one, and cannot know which are safe.`}
        />
        <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-4">
          <ChoiceField
            label="Design"
            value={design}
            onChange={setDesign}
            options={[
              { value: "full", label: "Every combination" },
              { value: "half", label: "Half" },
              { value: "quarter", label: "Quarter" },
              { value: "screening", label: "Screening" },
              { value: "response", label: "Curves" },
            ]}
          />
          <RangeField
            label="Repeats"
            min={1}
            max={6}
            step={1}
            value={repeats}
            onChange={setRepeats}
            format={String}
          />
          <RangeField
            label="Centre runs"
            min={0}
            max={6}
            step={1}
            value={centres}
            onChange={setCentres}
            format={String}
          />
          <RangeField
            label="Effect worth finding"
            min={0.5}
            max={3}
            step={0.25}
            value={effect}
            onChange={setEffect}
            format={(v) => `${fixed(v, 2)} spreads`}
          />
        </div>
        <Button
          className="mt-5"
          look="primary"
          busy={plan.isPending}
          needs={
            problem
              ? "Correct the factors above first."
              : factors.length < 2 && "Name at least two factors."
          }
          onClick={() => {
            plan.mutate({
              body: {
                factors,
                design,
                repeats,
                centres,
                blocks: repeats > 1 ? 2 : 1,
                effect,
                seed: 0,
              },
            });
          }}
        >
          Plan the runs
        </Button>
        <Problem>{plan.isError && problemIn(plan.error)}</Problem>
      </Section>
      {plan.data && planned && (
        <Section title="Run sheet">
          {JSON.stringify(planned.factors) !== JSON.stringify(factors) && (
            <p className="mb-3 max-w-prose font-medium" role="status">
              The factors have changed since. Plan the runs again to bring this sheet up to date.
            </p>
          )}
          <p className="mb-2 max-w-prose">
            {count(plan.data.runs.length)} runs. The chance of finding a change of{" "}
            {fixed(planned.effect ?? 1, 2)} spreads in one factor is{" "}
            <strong>{percent(plan.data.chance)}</strong>.
          </p>
          <p className="mb-4 max-w-prose text-sm text-muted">
            {plan.data.mixed_up.length === 0
              ? "Every factor and every pair of factors can be told apart."
              : `These cannot be told apart: ${plan.data.mixed_up.map((g) => g.join(" with ")).join("; ")}.`}{" "}
            Run them in this order, which is random within each block, so that a slow drift does not
            pass for an effect.
          </p>
          <SimpleTable
            head={["Run", "Block", ...planned.factors.map((f) => f.name)]}
            rows={plan.data.runs.map((r) => [
              count(r.run),
              count(r.block),
              ...r.settings.map(String),
            ])}
            save={{
              title: "Run sheet",
              summary: `${count(plan.data.runs.length)} runs in random order.`,
            }}
          />
          <Effects
            names={planned.factors.map((f) => f.name)}
            runs={plan.data.runs.map((r) => r.settings)}
          />
        </Section>
      )}
    </>
  );
}

function Effects({ names, runs }: { names: string[]; runs: number[][] }) {
  const [text, setText] = useState("");
  const effects = useMutation({ ...experimentEffectsMutation() });
  const values = numbers(text);
  return (
    <div className="mt-8">
      <h3 className="mb-2 font-medium">After the trial</h3>
      <TextArea
        mono
        label="One response for each run, in the order above"
        rows={3}
        value={text}
        onChange={setText}
        problem={numbersProblem(text)}
      />
      <Button
        className="mt-3"
        busy={effects.isPending}
        needs={
          values.length === runs.length
            ? numbersProblem(text) !== undefined && "Correct the responses above first."
            : `${count(values.length)} of ${count(runs.length)} given.`
        }
        onClick={() => {
          effects.mutate({ body: { names, settings: runs, response: values } });
        }}
      >
        Work out the effects
      </Button>
      <Problem>{effects.isError && problemIn(effects.error)}</Problem>
      {effects.data && (
        <SimpleTable
          head={["Factor", "From low to high", "95% interval"]}
          rows={effects.data.map((e) => [
            e.name,
            fixed(e.effect, 3),
            `${fixed(e.low, 3)} to ${fixed(e.high, 3)}${e.low > 0 || e.high < 0 ? "" : ", could be nothing"}`,
          ])}
        />
      )}
    </div>
  );
}

/** Fewer say too little about the spread to judge it. */
const MIN_READINGS = 50;

/** Ten parts, each measured three times by three people: a classic published study. */
const GAUGE_EXAMPLE = `0.29 0.41 0.64 | 0.08 0.25 0.07 | 0.04 -0.11 -0.15
-0.56 -0.68 -0.58 | -0.47 -1.22 -0.68 | -1.38 -1.13 -0.96
1.34 1.17 1.27 | 1.19 0.94 1.34 | 0.88 1.09 0.67
0.47 0.50 0.64 | 0.01 1.03 0.20 | 0.14 0.20 0.11
-0.80 -0.92 -0.84 | -0.56 -1.20 -1.28 | -1.46 -1.07 -1.45
0.02 -0.11 -0.21 | -0.20 0.22 0.06 | -0.29 -0.67 -0.49
0.59 0.75 0.66 | 0.47 0.55 0.83 | 0.02 0.01 0.21
-0.31 -0.20 -0.17 | -0.63 0.08 -0.34 | -0.46 -0.56 -0.49
2.26 1.99 2.01 | 1.80 2.12 2.19 | 1.77 1.45 1.87
-1.36 -1.25 -1.31 | -1.68 -1.62 -1.50 | -1.49 -1.77 -2.16`;

export function GaugeStudy() {
  const [text, setText] = useState("");
  const study = useMutation({ ...gaugeStudyMutation() });
  const { readings, problem } = readGauge(text);
  return (
    <>
      <PageHeader title="Gauge study">
        How much of a signal&apos;s spread is the measuring? Several people measure the same parts
        several times, and the spread is split between gauge, people and parts.
      </PageHeader>
      <Section title="Readings">
        <TextArea
          mono
          label="One part on each line. Each person's repeats separated by spaces, people by |"
          rows={11}
          value={text}
          onChange={setText}
          problem={problem}
          placeholder={"10.1 10.2 | 10.3 10.1\n9.8 9.9 | 9.9 10.0"}
        />
        <div className="mt-3 flex flex-wrap gap-3">
          <Button
            onClick={() => {
              setText(GAUGE_EXAMPLE);
            }}
          >
            Use the published example
          </Button>
          <Button
            look="primary"
            busy={study.isPending}
            needs={
              problem
                ? "Correct the readings above first."
                : readings.length < MIN_GAUGE_PARTS &&
                  `${count(readings.length)} of at least ${MIN_GAUGE_PARTS} parts given.`
            }
            onClick={() => {
              study.mutate({ body: { readings } });
            }}
          >
            Split the spread
          </Button>
        </div>
        <p className="mt-2 max-w-prose text-sm text-muted">
          The example is the study in the AIAG manual on measurement systems. SECOM has no repeated
          readings, so no study of its signals is possible.
        </p>
        <Problem>{study.isError && problemIn(study.error)}</Problem>
      </Section>
      {study.data && (
        <Section title="Where the spread comes from">
          <SimpleTable
            head={["From", "Share of the spread", "95% interval"]}
            rows={study.data.shares.map((s) => [
              {
                gauge: "The measuring, in all",
                equipment: "Repeating with one person",
                operators: "Different people",
                parts: "The parts themselves",
              }[s.source],
              percent(s.share),
              `${percent(s.low)} to ${percent(s.high)}`,
            ])}
            save={{
              title: "Gauge study",
              summary: `The gauge tells ${study.data.groups} groups of parts apart.`,
            }}
          />
          <p className="mt-3 max-w-prose">
            The gauge can tell about <strong>{count(study.data.groups)}</strong> groups of parts
            apart. Five or more is the usual wish. Shares are of the standard deviation, so they do
            not add up to 100%.
          </p>
          <p className="mt-2 max-w-prose text-sm text-muted">
            {study.data.p_interaction > 0.25
              ? "People measured every part alike, so their interaction counts as noise."
              : "Some people measured some parts differently, which counts towards the people."}
          </p>
        </Section>
      )}
    </>
  );
}

export function Capability() {
  const [text, setText] = useState("");
  const [lower, setLower] = useState("");
  const [upper, setUpper] = useState("");
  const capability = useMutation({ ...processCapabilityMutation() });
  const values = numbers(text);
  const wrongLimit = (s: string) => (Number.isFinite(Number(s)) ? undefined : "Use digits.");
  const limit = (s: string) => (s.trim() === "" ? null : Number(s));
  return (
    <>
      <PageHeader title="Capability">
        Room between what the process does and what is allowed. Refused while the process is not
        steady, because then the figure means nothing.
      </PageHeader>
      <Section title="Readings and limits">
        <TextArea
          mono
          label="Readings, in the order the parts were made"
          rows={5}
          value={text}
          onChange={setText}
          problem={numbersProblem(text)}
          hint={`${count(values.length)} of at least ${MIN_READINGS} readings given.`}
        />
        <div className="mt-4 flex flex-wrap items-start gap-4">
          <TextField
            label="Lower limit"
            inputMode="decimal"
            className="w-32"
            value={lower}
            onChange={setLower}
            problem={wrongLimit(lower)}
          />
          <TextField
            label="Upper limit"
            inputMode="decimal"
            className="w-32"
            value={upper}
            onChange={setUpper}
            problem={wrongLimit(upper)}
          />
        </div>
        <p className="mt-2 max-w-prose text-sm text-muted">
          One limit is enough. Limits come from the drawing or the customer, never from this tool:
          SECOM has none, so none is offered.
        </p>
        <Button
          className="mt-4"
          look="primary"
          busy={capability.isPending}
          needs={
            (numbersProblem(text) ?? wrongLimit(lower) ?? wrongLimit(upper))
              ? "Correct the numbers above first."
              : values.length < MIN_READINGS
                ? `Give at least ${MIN_READINGS} readings.`
                : limit(lower) === null && limit(upper) === null && "Give at least one limit."
          }
          onClick={() => {
            capability.mutate({ body: { values, lower: limit(lower), upper: limit(upper) } });
          }}
        >
          Judge it
        </Button>
        <Problem>{capability.isError && problemIn(capability.error)}</Problem>
      </Section>
      {capability.data && (
        <Section title="Result">
          {capability.data.steady && capability.data.index !== null ? (
            <p className="text-md">
              Capability {fixed(capability.data.index, 2)} ({fixed(capability.data.low ?? 0, 2)} to{" "}
              {fixed(capability.data.high ?? 0, 2)}). 1.33 is a common minimum.
            </p>
          ) : (
            <div className="max-w-prose">
              <p className="font-medium">No figure, because the process was not steady:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {capability.data.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-3 max-w-prose text-sm text-muted">
            {count(capability.data.outside)} of {count(capability.data.readings)} readings already
            lie outside the limits.{" "}
            {capability.data.bell_shaped
              ? "The readings have a bell shape."
              : "The readings do not have a bell shape, so the figure is based on their own spread."}
          </p>
        </Section>
      )}
    </>
  );
}

export function Fleet() {
  const [budget, setBudget] = useState(1);
  const query = useQuery(lineFleetOptions({ query: { budget } }));
  return (
    <>
      <PageHeader title="Fleet">
        Several lines side by side: which differ, what they share, and what each could pass on
        without revealing a single part.
      </PageHeader>
      <Result query={query} what="the lines" height={[755, 855]}>
        {(fleet) =>
          fleet.lines.length === 0 ? (
            <Empty title="Only SECOM is here">
              Lines with results appear once tables are brought in, or simulated, under{" "}
              <Link to="/datasets" className={LINK}>
                Other data
              </Link>
              .
            </Empty>
          ) : (
            <>
              <Section title="Lines">
                <SimpleTable
                  head={[
                    "Line",
                    "Parts",
                    "Failure rate",
                    "Borrowing from the others",
                    "Latest shifts",
                  ]}
                  rows={fleet.lines.map((l) => [
                    <span key="name" className="flex items-center gap-2">
                      <Link to="/datasets/$dataset" params={{ dataset: l.id }} className={LINK}>
                        {l.name}
                      </Link>
                      {l.simulated && <NotReal kind="Simulated" />}
                    </span>,
                    count(l.parts),
                    percent(l.rate),
                    `${percent(l.shrunken)} (${percent(l.low)} to ${percent(l.high)})`,
                    l.latest_shifted === null
                      ? ""
                      : `${count(l.latest_shifted)}${l.latest_expected ? `, about ${count(Math.round(l.latest_expected.value))} by chance` : ""}`,
                  ])}
                />
                <p className="mt-3 max-w-prose text-sm text-muted">
                  A line with few parts is pulled towards the others ({percent(fleet.overall)} over
                  all), and one with many keeps its own rate. Different ways of measuring can look
                  like different quality.
                </p>
              </Section>
              <Section title="Events on several lines">
                {fleet.events.length === 0 ? (
                  <Empty title="No date stands out on any line">
                    A date appears here once more signals change around it than chance would gather.
                  </Empty>
                ) : (
                  <SimpleTable
                    head={["Around", "Lines", "Shared"]}
                    rows={fleet.events.map((e) => [
                      day(e.date),
                      e.lines.join(", "),
                      e.shared ? "Yes" : "Only here",
                    ])}
                  />
                )}
                {fleet.lines.length === 1 && (
                  <p className="mt-3 max-w-prose text-sm text-muted">
                    There is one line so far, so nothing can be shared. Add another under{" "}
                    <Link to="/datasets" className={LINK}>
                      Other data
                    </Link>
                    .
                  </p>
                )}
              </Section>
              <Section title="What each line could pass on">
                <RangeField
                  label="Privacy budget"
                  min={0.25}
                  max={4}
                  step={0.25}
                  value={budget}
                  onChange={setBudget}
                  format={(v) => fixed(v, 2)}
                />
                <div className="mt-4">
                  <SimpleTable
                    head={["Line", "Parts", "Failed", "Rate", "Noise, 95%"]}
                    rows={fleet.private.map((p) => [
                      p.name,
                      count(Math.round(p.parts)),
                      fixed(p.failures, 1),
                      percent(p.rate),
                      `±${fixed(p.noise, 1)} parts`,
                    ])}
                  />
                </div>
                <p className="mt-3 max-w-prose text-sm text-muted">
                  Random noise is added to each count, so that nobody can tell whether any one part
                  is in it. A smaller budget means more noise and more privacy. The noise is drawn
                  afresh each time, and asking again spends the budget again.
                </p>
              </Section>
            </>
          )
        }
      </Result>
    </>
  );
}

export function MeasureLess() {
  const query = useQuery(measureLessOptions());
  return (
    <>
      <PageHeader title="Measure less">
        Measuring costs time. With 590 signals, many repeat each other. How many could go, and what
        would be lost?
      </PageHeader>
      <Result query={query} what="the comparison" height={[800, 895]}>
        {(r) => (
          <Section title="Keeping one signal for each family">
            <p className="mb-4 max-w-prose">
              {count(r.constant)} of {count(r.signals)} signals never change. Of the{" "}
              {count(r.varying)} others, families were formed on the first {count(r.earlier_parts)}{" "}
              parts and judged on the rest.
            </p>
            <Chart
              title="Signals kept, and changes still seen"
              summary={r.rows
                .map(
                  (x) =>
                    `${count(x.kept)} kept: ${count(x.caught)} of ${count(x.changes)} changes seen`,
                )
                .join(". ")}
              height={240}
              option={linesOption(
                [
                  {
                    name: "Share of changes still seen",
                    points: r.rows.map((x) => [x.kept, x.changes ? x.caught / x.changes : null]),
                  },
                ],
                {
                  x: (v) => `${Math.round(v)} kept`,
                  y: (v) => `${Math.round(v * 100)}%`,
                  min: 0,
                  max: 1,
                  zero: true,
                },
              )}
              table={<p className="text-sm">The table below holds the same numbers.</p>}
            />
            <div className="mt-6">
              <SimpleTable
                head={[
                  "Families when alike at",
                  "Kept",
                  "Dropped",
                  "Follow their stand-in, later",
                  "Changes still seen",
                ]}
                rows={r.rows.map((x) => [
                  fixed(x.strictness, 2),
                  count(x.kept),
                  count(x.dropped),
                  x.follows === null
                    ? ""
                    : `${fixed(x.follows, 2)}, the weakest tenth ${fixed(x.follows_low ?? 0, 2)}`,
                  `${count(x.caught)} of ${count(x.changes)}`,
                ])}
                save={{
                  title: "Measure less",
                  summary: "Families formed on earlier parts, judged on later ones.",
                }}
              />
            </div>
            <p className="mt-3 max-w-prose text-sm text-muted">
              A dropped signal&apos;s change counts as seen if its stand-in changed within 28 parts.
              A signal that repeats another today may be the only warning tomorrow, so none is
              called useless. SECOM records no cost of measuring, so no saving is shown.
            </p>
          </Section>
        )}
      </Result>
    </>
  );
}

export function Methods() {
  const queries = useQueryClient();
  const query = useQuery(methodsOptions());
  const exam = useMutation({
    ...examineMethodMutation(),
    onSuccess: () => queries.invalidateQueries({ queryKey: methodsQueryKey() }),
  });
  return (
    <>
      <PageHeader title="Methods">
        Every method that can judge whether a signal moved, built in or added by someone else. Each
        must pass the same examination before anyone relies on it.
      </PageHeader>
      <Section title="Installed">
        <Result query={query} what="the methods" height={[340, 360]}>
          {(methods) => (
            <SimpleTable
              head={[
                "Method",
                "From",
                "False alarms",
                "Faults found",
                "In use finds",
                "Examination",
              ]}
              rows={methods.map((m) => [
                m.name,
                m.source,
                m.false_alarms === null ? "not yet" : percent(m.false_alarms),
                m.found === null ? "not yet" : percent(m.found),
                m.found_in_use === null ? "not yet" : percent(m.found_in_use),
                <Button
                  key="exam"
                  aria-label={`Examine ${m.name}`}
                  // One at a time: each keeps the computer busy for about a minute.
                  disabled={exam.isPending && exam.variables.path.name !== m.name}
                  busy={exam.isPending && exam.variables.path.name === m.name}
                  onClick={() => {
                    exam.mutate({ path: { name: m.name } });
                  }}
                >
                  Examine
                </Button>,
              ])}
              save={{ title: "Methods and their examinations", summary: "At 5% false alarms." }}
            />
          )}
        </Result>
        {exam.isPending && (
          <p role="status" className="mt-2 text-sm">
            Examining {exam.variables.path.name}. The others wait until it is done.
          </p>
        )}
        <Problem>{exam.isError && problemIn(exam.error)}</Problem>
        <p className="mt-3 max-w-prose text-sm text-muted">
          The examination plants four kinds of fault, at four sizes, in real signals, and allows
          each method the same 5% of false alarms. It takes about a minute, and is forgotten when
          the product restarts. To add a method, install a package that offers one:
          examples/detector-plugin in the repository shows how.
        </p>
      </Section>
    </>
  );
}
