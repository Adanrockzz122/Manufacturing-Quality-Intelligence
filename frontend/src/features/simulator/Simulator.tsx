import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import {
  simulatePolicy,
  type ScenarioResponse,
  type SimulationRequest,
  type SimulationResponse,
} from "../../api/client";
import {
  deleteScenarioMutation,
  modelOptions,
  saveScenarioMutation,
  scenariosOptions,
  scenariosQueryKey,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { percent } from "../../lib/format";
import { Button } from "../../ui/Button";
import { HoldoutResult } from "../../ui/HoldoutResult";
import { Experimental, NotReal } from "../../ui/labels";
import { PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { sensitivityOption } from "./options";
import {
  amount,
  conclusion,
  entriesFrom,
  FIELDS,
  policyFrom,
  problemWith,
  searchFrom,
  searchFromPolicy,
  type Entries,
  type PolicySearch,
} from "./policy";
import { CompareScenarios } from "./CompareScenarios";
import { Explore } from "./Explore";
import { savingAt } from "./saving";
import { TextField } from "../../ui/field";
import { tell } from "../../ui/notice";
import { Problem } from "../../ui/Problem";
import { Remove } from "../../ui/Remove";

const route = getRouteApi("/simulator");
const MAX_COMPARED = 4;
const EXAMPLE: PolicySearch = {
  parts: 1000,
  rate: 5,
  inspect: 20,
  inspection: 2,
  found: 10,
  escaped: 110,
};

export function Simulator() {
  const model = useQuery(modelOptions());
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const [entries, setEntries] = useState<Entries>(() => entriesFrom(search));
  const policy = useMemo(() => policyFrom(searchFrom(entries)), [entries]);

  const change = (next: Entries) => {
    setEntries(next);
    void navigate({ search: searchFrom(next), replace: true, resetScroll: false });
  };

  return (
    <>
      <PageHeader title="Policy simulator" badge={<Experimental />}>
        What would an inspection policy need to achieve to pay off? Every amount is yours: SECOM
        holds no costs, so none are suggested.
      </PageHeader>
      <Result query={model} what="the model's result" height={[98, 158]}>
        {(data) => <HoldoutResult caution={data.caution} />}
      </Result>
      <div className="grid *:min-w-0 gap-x-12 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Section title="Your assumptions">
          <Form entries={entries} onChange={change} />
        </Section>
        <Section title="Result">
          {policy ? (
            <Outcome policy={policy} />
          ) : (
            <Empty title="Fill in every assumption to see a result">
              Use any currency, as long as all three costs share it.
            </Empty>
          )}
        </Section>
      </div>
      <Scenarios
        policy={policy}
        onLoad={(saved) => {
          change(entriesFrom(searchFromPolicy(saved)));
        }}
      />
      {policy && <Explore policy={policy} />}
    </>
  );
}

function Form({ entries, onChange }: { entries: Entries; onChange: (entries: Entries) => void }) {
  const [round, setRound] = useState(0);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      {FIELDS.map(({ key, label, hint }) => (
        <TextField
          // The fields start afresh, so that nothing is called wrong before it was touched.
          key={`${key}-${round}`}
          label={label}
          unit={hint}
          className="w-full"
          narrow
          inputMode="decimal"
          numeric
          value={entries[key]}
          problem={problemWith(key, entries[key])}
          onChange={(text) => {
            onChange({ ...entries, [key]: text });
          }}
        />
      ))}
      <div className="flex flex-wrap gap-3 pt-2">
        <Button
          onClick={() => {
            setRound(round + 1);
            onChange(entriesFrom(EXAMPLE));
          }}
        >
          Use made-up figures
        </Button>
        <Button
          onClick={() => {
            setRound(round + 1);
            onChange(entriesFrom({}));
          }}
        >
          Clear
        </Button>
      </div>
      <p className="text-xs text-muted">
        The last three can stay empty. Inspection then catches every failure it looks at and never
        rejects a good part, which is generous.
      </p>
    </form>
  );
}

function Outcome({ policy }: { policy: SimulationRequest }) {
  const query = useQuery({
    queryKey: ["simulate", policy],
    queryFn: async ({ signal }) =>
      (await simulatePolicy({ body: policy, signal, throwOnError: true })).data,
    // Keeps the last result in view while the next is worked out.
    placeholderData: keepPreviousData,
  });
  return (
    <Result query={query} what="the simulation" height={[570, 710]}>
      {(result) => <Figures result={result} />}
    </Result>
  );
}

function Figures({ result }: { result: SimulationResponse }) {
  const { saving, recall, assumptions, break_even_recall: needed } = result;
  const random = result.saving_with_random_inspection;
  const option = useMemo(() => sensitivityOption(result), [result]);
  return (
    // The label sits inside the box, so it stays with the figures in print and in screenshots.
    <div className="border border-dashed border-ink p-5">
      <p className="mb-4 text-sm">
        <NotReal kind="Simulated" /> <span className="text-muted">from your assumptions</span>
      </p>
      <dl className="flex flex-wrap gap-x-12 gap-y-4">
        <div>
          <dt className="text-sm text-muted">Saved by following the model</dt>
          <dd>
            <span className="text-xl font-semibold tabular-nums">{amount(saving.value)}</span>{" "}
            <span className="text-sm text-muted tabular-nums">
              ({amount(saving.low)} to {amount(saving.high)})
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Saved by picking at random</dt>
          <dd className="text-xl font-semibold tabular-nums">{amount(random)}</dd>
        </div>
      </dl>
      <p className="mt-4 max-w-prose text-sm" role="status">
        {conclusion(result)}
      </p>
      <div className="mt-6">
        <Chart
          title="Saving, by the share of failures found"
          summary={conclusion(result)}
          height={260}
          option={option}
          table={
            <SimpleTable
              head={["Case", "Failures found", "Simulated saving"]}
              rows={[
                ["Model, low end", percent(recall.low), amount(saving.low)],
                ["Model, on later production", percent(recall.value), amount(saving.value)],
                ["Model, high end", percent(recall.high), amount(saving.high)],
                ["Picking at random", percent(assumptions.inspected_share), amount(random)],
                ...(needed === null ? [] : [["Breaking even", percent(needed), "0"]]),
                ["Every failure", percent(1), amount(savingAt(assumptions, 1))],
              ]}
            />
          }
        />
        <p className="mt-2 text-xs text-muted">
          Dot with a thick line: what the model found on later production, and its 95% interval.
          Diamond: picking at random.{needed !== null && " Dashed upright line: breaking even."}
        </p>
      </div>
    </div>
  );
}

function Scenarios({
  policy,
  onLoad,
}: {
  policy: SimulationRequest | undefined;
  onLoad: (policy: SimulationRequest) => void;
}) {
  const queries = useQueryClient();
  const scenarios = useQuery(scenariosOptions());
  const [name, setName] = useState("");
  const [compared, setCompared] = useState<readonly number[]>([]);
  const refresh = () => queries.invalidateQueries({ queryKey: scenariosQueryKey() });
  const save = useMutation({
    ...saveScenarioMutation(),
    onSuccess: async () => {
      setName("");
      tell("Scenario saved");
      await refresh();
    },
  });
  const remove = useMutation({
    ...deleteScenarioMutation(),
    onSuccess: async () => {
      tell("Scenario deleted");
      await refresh();
    },
  });
  const ready = policy !== undefined && name.trim() !== "";

  const actions = (scenario: ScenarioResponse) => (
    <span className="flex justify-end gap-1">
      <Button
        look="plain"
        aria-label={`Open ${scenario.name}`}
        onClick={() => {
          onLoad(scenario.assumptions);
          tell(`${scenario.name} opened above`);
        }}
      >
        Open
      </Button>
      <Remove
        what={scenario.name}
        busy={remove.isPending && remove.variables.path.scenario_id === scenario.id}
        onConfirm={() => {
          remove.mutate({ path: { scenario_id: scenario.id } });
        }}
      >
        The saved assumptions are deleted for good.
      </Remove>
    </span>
  );

  return (
    <Section title="Saved scenarios">
      <form
        className="mb-6 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) save.mutate({ body: { name: name.trim(), assumptions: policy } });
        }}
      >
        <TextField
          label="Name"
          className="w-64"
          maxLength={80}
          value={name}
          onChange={(next) => {
            setName(next);
            save.reset();
          }}
        />
        <Button
          type="submit"
          look="primary"
          busy={save.isPending}
          needs={policy ? !name.trim() && "Give it a name." : "Fill in every assumption first."}
        >
          Save scenario
        </Button>
      </form>
      <Problem className="mb-4">
        {(save.isError && problemIn(save.error)) || (remove.isError && problemIn(remove.error))}
      </Problem>
      <Result query={scenarios} what="saved scenarios" height={[75, 95]}>
        {(saved) =>
          saved.length === 0 ? (
            <Empty title="Nothing saved yet">
              A scenario keeps your assumptions, not the result, so it is always worked out again.
            </Empty>
          ) : (
            <>
              <SimpleTable
                label="Table of saved scenarios"
                head={[
                  "Compare",
                  "Name",
                  "Parts",
                  "Fail",
                  "Inspected",
                  "Inspection",
                  "Found",
                  "Escaped",
                  "Actions",
                ]}
                rows={saved.map((scenario) => {
                  const a = scenario.assumptions;
                  return [
                    <input
                      key="compare"
                      type="checkbox"
                      aria-label={`Compare ${scenario.name}`}
                      checked={compared.includes(scenario.id)}
                      disabled={compared.length >= MAX_COMPARED && !compared.includes(scenario.id)}
                      onChange={(event) => {
                        setCompared(
                          event.target.checked
                            ? [...compared, scenario.id]
                            : compared.filter((id) => id !== scenario.id),
                        );
                      }}
                      className="size-4 accent-accent"
                    />,
                    scenario.name,
                    amount(a.parts),
                    percent(a.failure_rate),
                    percent(a.inspected_share),
                    String(a.inspection_cost),
                    String(a.found_failure_cost),
                    String(a.escaped_failure_cost),
                    actions(scenario),
                  ];
                })}
              />
              {saved.length > 1 && compared.length < 2 && (
                <p className="mt-3 text-sm text-muted">
                  Tick two or more to compare them, up to {MAX_COMPARED}.
                </p>
              )}
              {compared.length >= MAX_COMPARED && saved.length > MAX_COMPARED && (
                <p className="mt-3 text-sm text-muted">
                  {MAX_COMPARED} at most. Untick one to compare another.
                </p>
              )}
              <CompareScenarios scenarios={saved.filter((s) => compared.includes(s.id))} />
            </>
          )
        }
      </Result>
    </Section>
  );
}
