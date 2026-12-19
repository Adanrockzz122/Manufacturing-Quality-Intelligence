import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { LoopRun } from "../../api/client";
import { loopStep, loopTrial } from "../../api/client";
import { loopTruthOptions } from "../../api/client/@tanstack/react-query.gen";
import { fixed, percent } from "../../lib/format";
import { Button } from "../../ui/Button";
import { RangeField } from "../../ui/filters";
import { NotReal } from "../../ui/labels";
import { PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Problem } from "../../ui/Problem";
import { TextField } from "../../ui/field";
import { Loading } from "../../ui/states";

const MAX_FACTORS = 5;
const SETTING: Partial<Record<string, string>> = { "-1": "low", "0": "middle", "1": "high" };
const said = (v: number) => SETTING[String(v)] ?? fixed(v, 2);

/** How much a run would teach, beside the best one. The amounts themselves have no unit. */
const taught = (worth: number, best: number) =>
  worth >= best * 0.995 ? "(teaches the most)" : `(teaches ${percent(worth / best)} as much)`;

export function Loop() {
  const [text, setText] = useState("Temperature, Pressure, Time");
  const names = text
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  const [precision, setPrecision] = useState(0.75);
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 30));
  const [runs, setRuns] = useState<LoopRun[]>([]);
  const [shown, setShown] = useState(false);
  const step = useQuery({
    queryKey: ["loop", names, runs, precision],
    queryFn: async ({ signal }) =>
      (await loopStep({ body: { names, runs, precision }, signal, throwOnError: true })).data,
    enabled: names.length >= 2 && names.length <= MAX_FACTORS,
    placeholderData: keepPreviousData,
  });
  const trial = useMutation({
    mutationFn: async (settings: number[]) =>
      (await loopTrial({ body: { seed, settings, run: runs.length }, throwOnError: true })).data,
    onSuccess: (response, settings) => {
      setRuns([...runs, { settings, response }]);
    },
  });
  const state = step.data;
  return (
    <>
      <PageHeader title="Guided experiments" badge={<NotReal kind="Synthetic" />}>
        A simulated process with hidden effects. The loop proposes the run that would teach the
        most; you approve each one. It never touches a real setting, and proposes only your own low,
        middle and high settings.
      </PageHeader>
      <Section title="The question">
        <TextField
          label="Factors, separated by commas"
          value={text}
          disabled={runs.length > 0}
          onChange={setText}
          problem={
            names.length < 2
              ? "Name at least two factors."
              : names.length > MAX_FACTORS && `Name at most ${MAX_FACTORS} factors.`
          }
          hint={
            runs.length > 0
              ? "Fixed once the first run is done, because every run belongs to these factors."
              : "Two to five."
          }
        />
        <div className="mt-4">
          <RangeField
            label="An effect smaller than this does not matter"
            min={0.25}
            max={3}
            step={0.25}
            value={precision}
            onChange={setPrecision}
            format={(v) => fixed(v, 2)}
          />
        </div>
        <Problem>{step.isError && problemIn(step.error)}</Problem>
      </Section>
      {step.isPending && step.isFetching && <Loading label="Loading the proposals" height={600} />}
      {state && (
        <>
          <Section
            title={`What is believed after ${state.runs} ${state.runs === 1 ? "run" : "runs"}`}
          >
            <SimpleTable
              head={["Factor", "From low to high", "95% interval", "Settled"]}
              rows={state.effects.map((e) => [
                e.name,
                fixed(e.effect, 2),
                `${fixed(e.low, 2)} to ${fixed(e.high, 2)}`,
                e.settled ? "Yes" : "Not yet",
              ])}
            />
            <p className="mt-3 max-w-prose font-medium" role="status">
              {state.settled
                ? "Every effect is settled: its direction is known, or it is known to be too small to matter. Stop here."
                : "Some effects are not settled yet."}
            </p>
          </Section>
          {!state.settled && (
            <Section title="Runs worth doing next">
              <ul className="space-y-3">
                {state.proposals.map((p, i) => (
                  <li key={p.settings.join()} className="flex flex-wrap items-center gap-4">
                    <span>
                      {names.map((n, j) => `${n} ${said(p.settings[j] ?? 0)}`).join(", ")}
                      <span className="text-sm text-muted">
                        {" "}
                        {taught(p.worth, state.proposals[0]?.worth ?? p.worth)}
                      </span>
                    </span>
                    <Button
                      look={i === 0 ? "primary" : undefined}
                      busy={trial.isPending && trial.variables === p.settings}
                      disabled={trial.isPending && trial.variables !== p.settings}
                      aria-label={`Approve run ${i + 1}`}
                      onClick={() => {
                        trial.mutate(p.settings);
                      }}
                    >
                      Approve
                    </Button>
                  </li>
                ))}
              </ul>
              <Problem>{trial.isError && problemIn(trial.error)}</Problem>
            </Section>
          )}
          {runs.length > 0 && (
            <Section title="Runs done">
              <SimpleTable
                head={["Run", ...names, "Response"]}
                rows={runs.map((r, i) => [
                  String(i + 1),
                  ...r.settings.map(said),
                  fixed(r.response, 2),
                ])}
                save={{
                  title: "Runs done",
                  summary: "Synthetic responses from a simulated process.",
                }}
              />
            </Section>
          )}
          <Section title="The hidden effects">
            {shown ? (
              <Truth seed={seed} names={names} />
            ) : (
              <Button
                onClick={() => {
                  setShown(true);
                }}
              >
                Show the true effects
              </Button>
            )}
          </Section>
        </>
      )}
    </>
  );
}

function Truth({ seed, names }: { seed: number; names: string[] }) {
  const query = useQuery(loopTruthOptions({ query: { seed, factors: names.length } }));
  return (
    <Result query={query} what="the true effects" height={140}>
      {(effects) => (
        <SimpleTable
          head={["Factor", "True effect from low to high"]}
          rows={effects.map((v, i) => [names[i] ?? "", fixed(v, 2)])}
        />
      )}
    </Result>
  );
}
