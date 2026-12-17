import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";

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
  type Key,
  type PolicySearch,
} from "./policy";
import { CompareScenarios } from "./CompareScenarios";
import { Explore } from "./Explore";
import { savingAt } from "./saving";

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
      <Result query={model} what="the model's result" height={140}>
        {(data) => <HoldoutResult caution={data.caution} />}
      </Result>
      <div className="mt-10 grid *:min-w-0 gap-x-12 lg:grid-cols-[20rem_minmax(0,1fr)]">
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
      {policy && <Explore policy={policy} />}
      <Scenarios
        policy={policy}
        onLoad={(saved) => {
          change(entriesFrom(searchFromPolicy(saved)));
        }}
      />
    </>
  );
}

function Form({ entries, onChange }: { entries: Entries; onChange: (entries: Entries) => void }) {
  const id = useId();
  // Nothing is called wrong until it has been touched.
  const [touched, setTouched] = useState<ReadonlySet<Key>>(new Set());
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTouched(new Set(FIELDS.map((f) => f.key)));
      }}
    >
      {FIELDS.map(({ key, label, hint }) => {
        const problem = touched.has(key) ? problemWith(key, entries[key]) : undefined;
        return (
          <div key={key}>
            <label htmlFor={`${id}-${key}`} className="mb-1 block text-sm">
              {label}
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`${id}-${key}`}
                inputMode="decimal"
                autoComplete="off"
                value={entries[key]}
                aria-invalid={problem !== undefined}
                aria-describedby={problem ? `${id}-${key}-problem` : undefined}
                onChange={(event) => {
                  onChange({ ...entries, [key]: event.target.value });
                }}
                onBlur={() => {
                  setTouched(new Set([...touched, key]));
                }}
                className="h-8 w-36 rounded-sm border border-control bg-surface px-2 text-right tabular-nums aria-invalid:border-2 aria-invalid:border-ink"
              />
              {hint && <span className="text-sm text-muted">{hint}</span>}
            </div>
            {problem && (
              <p id={`${id}-${key}-problem`} className="mt-1 text-sm font-medium">
                {problem}
              </p>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-3 pt-2">
        <Button
          onClick={() => {
            setTouched(new Set());
            onChange(entriesFrom(EXAMPLE));
          }}
        >
          Use made-up figures
        </Button>
        <Button
          onClick={() => {
            setTouched(new Set());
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
    <Result query={query} what="the simulation" height={480}>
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
  const id = useId();
  const queries = useQueryClient();
  const scenarios = useQuery(scenariosOptions());
  const [name, setName] = useState("");
  const [deleting, setDeleting] = useState<number | null>(null);
  const [compared, setCompared] = useState<readonly number[]>([]);
  const refresh = () => queries.invalidateQueries({ queryKey: scenariosQueryKey() });
  const save = useMutation({
    ...saveScenarioMutation(),
    onSuccess: async () => {
      setName("");
      await refresh();
    },
  });
  const remove = useMutation({
    ...deleteScenarioMutation(),
    onSuccess: async () => {
      setDeleting(null);
      await refresh();
    },
  });
  const ready = policy !== undefined && name.trim() !== "";

  const actions = (scenario: ScenarioResponse) =>
    deleting === scenario.id ? (
      <span className="flex items-center gap-2">
        Delete it for good?
        <Button
          disabled={remove.isPending}
          onClick={() => {
            remove.mutate({ path: { scenario_id: scenario.id } });
          }}
        >
          Delete
        </Button>
        <Button
          onClick={() => {
            setDeleting(null);
          }}
        >
          Keep
        </Button>
      </span>
    ) : (
      <span className="flex gap-2">
        <Button
          aria-label={`Open ${scenario.name}`}
          onClick={() => {
            onLoad(scenario.assumptions);
          }}
        >
          Open
        </Button>
        <Button
          aria-label={`Delete ${scenario.name}`}
          onClick={() => {
            setDeleting(scenario.id);
          }}
        >
          Delete
        </Button>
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
        <div>
          <label htmlFor={id} className="mb-1 block text-xs text-muted">
            Name
          </label>
          <input
            id={id}
            value={name}
            maxLength={80}
            onChange={(event) => {
              setName(event.target.value);
              save.reset();
            }}
            className="h-8 w-64 rounded-sm border border-control bg-surface px-2 text-sm"
          />
        </div>
        <Button type="submit" look="primary" disabled={!ready || save.isPending}>
          Save scenario
        </Button>
        {!policy && (
          <p className="flex h-8 items-center text-sm text-muted">
            Fill in every assumption first.
          </p>
        )}
      </form>
      <div role="alert" className="text-sm font-medium">
        {save.isError && <p className="mb-4">{problemIn(save.error)}</p>}
        {remove.isError && <p className="mb-4">{problemIn(remove.error)}</p>}
      </div>
      <Result query={scenarios} what="saved scenarios" height={80}>
        {(saved) =>
          saved.length === 0 ? (
            <Empty title="Nothing saved yet">
              A scenario keeps your assumptions, not the result, so it is always worked out again.
            </Empty>
          ) : (
            <>
              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Table of saved scenarios"
              >
                <SimpleTable
                  head={[
                    "Compare",
                    "Name",
                    "Parts",
                    "Fail",
                    "Inspected",
                    "Inspection",
                    "Found",
                    "Escaped",
                    "",
                  ]}
                  rows={saved.map((scenario) => {
                    const a = scenario.assumptions;
                    return [
                      <input
                        key="compare"
                        type="checkbox"
                        aria-label={`Compare ${scenario.name}`}
                        checked={compared.includes(scenario.id)}
                        disabled={
                          compared.length >= MAX_COMPARED && !compared.includes(scenario.id)
                        }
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
              </div>
              <CompareScenarios scenarios={saved.filter((s) => compared.includes(s.id))} />
            </>
          )
        }
      </Result>
    </Section>
  );
}
