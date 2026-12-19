import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";

import type { FaultRequest, Round, Scored, Truth } from "../../api/client";
import {
  answerRoundMutation,
  factoryRunsOptions,
  factoryRunsQueryKey,
  getRoundOptions,
  getRoundQueryKey,
  revealMutation,
  roundResultOptions,
  spendTestMutation,
  startFactoryMutation,
  startRoundMutation,
} from "../../api/client/@tanstack/react-query.gen";
import { count, fixed, percent } from "../../lib/format";
import { Button } from "../../ui/Button";
import { RangeField, SelectField } from "../../ui/filters";
import { NotReal } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { BackLink, PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { Problem } from "../../ui/Problem";
import { tell } from "../../ui/notice";

type Kind = FaultRequest["kind"];
const KIND: Record<Kind, string> = {
  heater: "Heater: heat rises in one step",
  wear: "Wear: builds faster than usual",
  sensor: "Sensor: some signals measured differently",
  batch: "Batch: one batch of material unlike the others",
};
const KINDS = Object.keys(KIND) as Kind[];
const MAX_FAULTS = 4;
const SIGNALS = Array.from({ length: 30 }, (_, i) => `V${String(i + 1).padStart(2, "0")}`);

export function Factory() {
  const queries = useQueryClient();
  const runs = useQuery(factoryRunsOptions());
  const [faults, setFaults] = useState<FaultRequest[]>([{ kind: "heater", start: 900, size: 1 }]);
  const start = useMutation({
    ...startFactoryMutation(),
    onSuccess: () => {
      tell("The factory has run");
      return queries.invalidateQueries({ queryKey: factoryRunsQueryKey() });
    },
  });
  const made = (runs.data ?? []).filter((r) => r.kind === "factory");
  return (
    <>
      <PageHeader title="Virtual factory" badge={<NotReal kind="Synthetic" />}>
        A simulated process whose true causes are known. Break something, watch the monitoring
        screens react, then reveal what was really wrong. It resembles no real plant.
      </PageHeader>
      <Section title="Break something">
        <ul className="space-y-4">
          {faults.map((fault, i) => (
            <li key={i} className="flex flex-wrap items-end gap-x-6 gap-y-3">
              <SelectField
                label={`Fault ${i + 1}`}
                value={fault.kind}
                onChange={(kind) => {
                  setFaults(faults.map((f, j) => (j === i ? { ...f, kind } : f)));
                }}
                options={KINDS.map((k) => ({ value: k, label: KIND[k] }))}
              />
              <RangeField
                label="From part"
                min={100}
                max={1450}
                step={50}
                value={fault.start}
                onChange={(start) => {
                  setFaults(faults.map((f, j) => (j === i ? { ...f, start } : f)));
                }}
                format={count}
              />
              <RangeField
                label="Size"
                min={0.25}
                max={3}
                step={0.25}
                value={fault.size ?? 1}
                onChange={(size) => {
                  setFaults(faults.map((f, j) => (j === i ? { ...f, size } : f)));
                }}
                format={(v) => `${fixed(v, 2)}×`}
              />
              <Button
                aria-label={`Remove fault ${i + 1}`}
                onClick={() => {
                  setFaults(faults.filter((_, j) => j !== i));
                }}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button
            needs={faults.length >= MAX_FAULTS && "Four faults at most."}
            onClick={() => {
              setFaults([...faults, { kind: "batch", start: 600, size: 1 }]);
            }}
          >
            Add a fault
          </Button>
          <Button
            look="primary"
            busy={start.isPending}
            onClick={() => {
              start.mutate({ body: { faults } });
            }}
          >
            {faults.length === 0 ? "Run it with nothing broken" : "Run the factory"}
          </Button>
        </div>
        <Problem>{start.isError && problemIn(start.error)}</Problem>
        <p className="mt-3 max-w-prose text-sm text-muted">
          1,500 parts, 30 signals in five families, two ovens and a batch of material every 150
          parts. Wear builds up and maintenance resets it every 400 parts, so the process changes
          even when nothing is broken.
        </p>
      </Section>
      <Section title="Runs">
        <Result query={runs} what="the runs" height={[75, 75]}>
          {() =>
            made.length === 0 ? (
              <Empty title="No run yet">
                Choose what to break above, then run the factory. Its parts appear under Other data.
              </Empty>
            ) : (
              <ul className="max-w-3xl space-y-6">
                {made.map((run) => (
                  <li key={run.id} className="border-t border-line pt-4 first:border-0 first:pt-0">
                    <p>
                      Run {run.id},{" "}
                      {run.dataset ? (
                        <Link
                          to="/datasets/$dataset"
                          params={{ dataset: run.dataset }}
                          className={LINK}
                        >
                          its monitoring
                        </Link>
                      ) : (
                        "no table"
                      )}
                      . {run.revealed_at ? "The truth has been seen." : "The truth is hidden."}
                    </p>
                    <Reveal id={run.id} />
                  </li>
                ))}
              </ul>
            )
          }
        </Result>
      </Section>
    </>
  );
}

function Reveal({ id }: { id: number }) {
  const reveal = useMutation({ ...revealMutation() });
  if (reveal.data) return <TruthTable truth={reveal.data} />;
  return (
    <>
      <Button
        className="mt-2"
        busy={reveal.isPending}
        onClick={() => {
          reveal.mutate({ path: { run_id: id } });
        }}
      >
        Reveal what was wrong
      </Button>
      <Problem>{reveal.isError && problemIn(reveal.error)}</Problem>
    </>
  );
}

function TruthTable({ truth }: { truth: Truth }) {
  return (
    <div className="mt-3">
      {truth.faults.length === 0 ? (
        <p>Nothing was broken. Anything the screens found was the process changing as usual.</p>
      ) : (
        <SimpleTable
          head={["What", "From part", "Signals moved", "Real"]}
          rows={truth.faults.map((f) => [
            String(f.what),
            count(Number(f.start)),
            (f.signals as string[]).join(", "),
            f.real ? "Yes" : "No: only the measuring changed",
          ])}
        />
      )}
      <p className="mt-2 text-sm text-muted">
        What makes parts fail here: {truth.causes_of_failure.join("; ")}.
      </p>
    </div>
  );
}

export function Gym() {
  const navigate = useNavigate();
  const start = useMutation({
    ...startRoundMutation(),
    onSuccess: (round) => void navigate({ to: "/gym/$round", params: { round: round.id } }),
  });
  const runs = useQuery(factoryRunsOptions());
  const rounds = (runs.data ?? []).filter((r) => r.kind === "gym");
  return (
    <>
      <PageHeader title="Quality gym" badge={<NotReal kind="Synthetic" />}>
        Something may have gone wrong in a simulated process. Find what, when and where, with a
        limited number of tests. You are scored on how sure you said you were, not only on being
        right.
      </PageHeader>
      <Section title="A new round">
        <Button
          look="primary"
          busy={start.isPending}
          onClick={() => {
            start.mutate({});
          }}
        >
          Start a round
        </Button>
        <Problem>{start.isError && problemIn(start.error)}</Problem>
      </Section>
      <Section title="Rounds">
        <Result query={runs} what="the rounds" height={[75, 75]}>
          {() =>
            rounds.length === 0 ? (
              <Empty title="No round yet">
                A round gives you 1,500 parts and 20 tests. It may hold a fault, or none at all.
              </Empty>
            ) : (
              <SimpleTable
                head={["Round", "State"]}
                rows={rounds.map((r) => [
                  <Link key="link" to="/gym/$round" params={{ round: r.id }} className={LINK}>
                    Round {r.id}
                  </Link>,
                  r.revealed_at ? "Answered" : "Under way",
                ])}
              />
            )
          }
        </Result>
      </Section>
    </>
  );
}

const roundRoute = getRouteApi("/gym/$round");

const BACK = <BackLink to="/gym">Back to the gym</BackLink>;

export function GymRound() {
  const { round } = roundRoute.useParams();
  const query = useQuery(getRoundOptions({ path: { round_id: round } }));
  return (
    <>
      {!query.data && <p className="mb-6">{BACK}</p>}
      <Result query={query} what="the round" height={600}>
        {(data) => <Playing round={data} />}
      </Result>
    </>
  );
}

function Playing({ round }: { round: Round }) {
  const queries = useQueryClient();
  const key = getRoundQueryKey({ path: { round_id: round.id } });
  const spend = useMutation({
    ...spendTestMutation(),
    onSuccess: (next) => {
      queries.setQueryData(key, next);
    },
  });
  const [signal, setSignal] = useState("V01");
  const [at, setAt] = useState(900);
  const [from, setFrom] = useState(1000);
  const left = round.budget - round.tests.length;
  return (
    <>
      <PageHeader title={`Round ${round.id}`} badge={<NotReal kind="Synthetic" />} back={BACK}>
        {round.brief}
      </PageHeader>
      <p className="mb-6 text-sm">
        The parts are in{" "}
        <Link to="/datasets/$dataset" params={{ dataset: round.dataset }} className={LINK}>
          their own table
        </Link>
        , with every monitoring screen. Looking there is free; only tests here cost.
      </p>
      {!round.finished && (
        <Section title={`Tests: ${count(left)} of ${count(round.budget)} left`}>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <SelectField
              label="Signal"
              value={signal}
              onChange={setSignal}
              options={SIGNALS.map((s) => ({ value: s, label: s }))}
            />
            <RangeField
              label="Compare from part"
              min={300}
              max={1400}
              step={25}
              value={at}
              onChange={setAt}
              format={count}
            />
            <Button
              busy={spend.isPending}
              needs={left === 0 && "No test is left."}
              onClick={() => {
                spend.mutate({
                  path: { round_id: round.id },
                  body: { test: "compare", signal, at },
                });
              }}
            >
              Compare before and after
            </Button>
          </div>
          <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-4">
            <RangeField
              label="Failure rate from part"
              min={0}
              max={1400}
              step={50}
              value={from}
              onChange={setFrom}
              format={count}
            />
            <Button
              busy={spend.isPending}
              needs={left === 0 && "No test is left."}
              onClick={() => {
                spend.mutate({
                  path: { round_id: round.id },
                  body: { test: "failure_rate", start: from, end: Math.min(1500, from + 100) },
                });
              }}
            >
              Failure rate of the next 100 parts
            </Button>
          </div>
          <Problem>{spend.isError && problemIn(spend.error)}</Problem>
        </Section>
      )}
      {round.tests.length > 0 && (
        <Section title="What the tests said">
          <SimpleTable
            head={["Test", "Where", "Found", "95% interval"]}
            rows={round.tests.map((t) =>
              t.test === "compare"
                ? [
                    `${String(t.signal)} moved`,
                    `from part ${count(Number(t.at))}`,
                    `${fixed(Number(t.shift), 2)} spreads`,
                    `${fixed(Number(t.low), 2)} to ${fixed(Number(t.high), 2)}`,
                  ]
                : [
                    "Failure rate",
                    `parts ${count(Number(t.start))} to ${count(Number(t.end))}`,
                    percent(Number(t.rate)),
                    `${percent(Number(t.low))} to ${percent(Number(t.high))}`,
                  ],
            )}
          />
        </Section>
      )}
      {round.finished ? <Finished id={round.id} /> : <AnswerForm id={round.id} />}
    </>
  );
}

function AnswerForm({ id }: { id: number }) {
  const queries = useQueryClient();
  const groupId = useId();
  const [kind, setKind] = useState<Kind>("heater");
  const [start, setStart] = useState(900);
  const [signals, setSignals] = useState<string[]>([]);
  const [confidence, setConfidence] = useState(0.5);
  const answer = useMutation({
    ...answerRoundMutation(),
    onSuccess: () => queries.invalidateQueries(),
  });
  return (
    <Section title="Your answer">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <SelectField
          label="What happened"
          value={kind}
          onChange={setKind}
          options={KINDS.map((k) => ({ value: k, label: KIND[k] }))}
        />
        <RangeField
          label="From part"
          min={0}
          max={1500}
          step={25}
          value={start}
          onChange={setStart}
          format={count}
        />
        <RangeField
          label="How sure you are of what happened"
          min={0}
          max={1}
          step={0.05}
          value={confidence}
          onChange={setConfidence}
          format={percent}
        />
      </div>
      <fieldset className="mt-5">
        <legend id={groupId} className="mb-2 text-xs text-muted">
          Signals it moved
        </legend>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {SIGNALS.map((s) => (
            <li key={s}>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={signals.includes(s)}
                  onChange={(event) => {
                    setSignals(
                      event.target.checked ? [...signals, s] : signals.filter((x) => x !== s),
                    );
                  }}
                  className="size-4 accent-accent"
                />
                {s}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <Button
        className="mt-5"
        look="primary"
        busy={answer.isPending}
        onClick={() => {
          answer.mutate({ path: { round_id: id }, body: { kind, start, signals, confidence } });
        }}
      >
        Give the answer and see the truth
      </Button>
      <Problem>{answer.isError && problemIn(answer.error)}</Problem>
      <p className="mt-2 max-w-prose text-sm text-muted">
        Once given, the answer cannot be changed. Naming a signal that did not move counts as a
        false conclusion.
      </p>
    </Section>
  );
}

function Finished({ id }: { id: number }) {
  const query = useQuery(roundResultOptions({ path: { round_id: id } }));
  return (
    <Section title="How it went">
      <Result query={query} what="the score" height={300}>
        {(result) => <Score result={result} />}
      </Result>
    </Section>
  );
}

function Score({ result }: { result: Scored }) {
  const s = result.score;
  return (
    <>
      <p className="text-md">
        <strong>{count(Number(s.points))} points.</strong>{" "}
        {s.right_kind ? "You named what happened." : "What happened was something else."} The start
        was {count(Number(s.start_off_by))} parts off.
      </p>
      <SimpleTable
        head={["", ""]}
        rows={[
          ["Signals found", (s.signals_found as string[]).join(", ") || "none"],
          ["Signals missed", (s.signals_missed as string[]).join(", ") || "none"],
          ["False conclusions", (s.false_conclusions as string[]).join(", ") || "none"],
          ["Tests spent", count(Number(s.tests_spent))],
          ["Tests on signals that had not moved", count(Number(s.tests_on_unmoved_signals))],
          ["Brier score of your confidence, lower is better", fixed(Number(s.brier), 3)],
        ]}
      />
      <TruthTable truth={result.truth} />
    </>
  );
}
