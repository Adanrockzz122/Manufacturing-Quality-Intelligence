import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";

import { HERE } from "../../demo/demo";
import type { ColumnGuess, Dataset, DatasetResult, Preview } from "../../api/client";
import {
  addDatasetMutation,
  addSimulatedMutation,
  datasetResultOptions,
  datasetSignalOptions,
  datasetsOptions,
  datasetsQueryKey,
  previewMutation,
  removeDatasetMutation,
  workAgainMutation,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { barOption, linesOption } from "../../charts/lines";
import { rateOption } from "../../charts/options";
import { asDate, count, day, fixed, percent, periodName, reading, stamp } from "../../lib/format";
import { Button } from "../../ui/Button";
import { SelectField } from "../../ui/filters";
import { NotReal } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { BackLink, PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty, Failed } from "../../ui/states";
import { Heat } from "../drift/Heat";
import { KIND_NAMES, shiftKind, shiftSteps } from "../words";
import { Problem } from "../../ui/Problem";
import { TextField } from "../../ui/field";
import { tell } from "../../ui/notice";
import { Remove } from "../../ui/Remove";
import { Steps } from "../../ui/Steps";

const STATUS: Record<Dataset["status"], string> = {
  waiting: "Waiting its turn",
  working: "Being worked out",
  ready: "Ready",
  failed: "Could not be worked out",
};
const ORIGIN: Record<Dataset["origin"], string> = {
  upload: "Brought in",
  simulated: "Simulated",
  live: "Live",
};

export function Datasets() {
  const queries = useQueryClient();
  const query = useQuery({
    ...datasetsOptions(),
    refetchInterval: ({ state }) =>
      state.data?.some((d) => d.status === "waiting" || d.status === "working") ? 3000 : false,
  });
  const refresh = () => queries.invalidateQueries({ queryKey: datasetsQueryKey() });
  const simulate = useMutation({
    ...addSimulatedMutation(),
    onSuccess: () => {
      tell("Three simulated lines are being worked out");
      return refresh();
    },
  });
  return (
    <>
      <PageHeader title="Other data">
        Bring in a table of parts from another line, and get the same monitoring as for SECOM. It
        stays {HERE}.
      </PageHeader>
      <Upload
        onDone={() => {
          void refresh();
        }}
      />
      <Section title="Tables kept here">
        <Result query={query} what="the tables" height={[75, 75]}>
          {(rows) =>
            rows.length === 0 ? (
              <Empty title="No table yet">
                Bring one in above, or make simulated lines to try the screens that need several.
              </Empty>
            ) : (
              <SimpleTable
                head={["Table", "Kind", "Parts", "Signals", "State"]}
                rows={rows.map((d) => [
                  <Link
                    key="link"
                    to="/datasets/$dataset"
                    params={{ dataset: d.id }}
                    className={LINK}
                  >
                    {d.name}
                  </Link>,
                  d.origin === "simulated" ? (
                    <NotReal key="kind" kind="Simulated" />
                  ) : (
                    ORIGIN[d.origin]
                  ),
                  count(d.parts),
                  count(d.signals),
                  STATUS[d.status],
                ])}
              />
            )
          }
        </Result>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            busy={simulate.isPending}
            onClick={() => {
              simulate.mutate({ query: { lines: 3 } });
            }}
          >
            Make three simulated lines
          </Button>
          <p className="max-w-prose text-sm text-muted">
            Made up from nothing, with presses, crews and batches that do not exist. They share one
            change, so that the fleet view has something to find.
          </p>
        </div>
        <Problem>{simulate.isError && problemIn(simulate.error)}</Problem>
      </Section>
    </>
  );
}

const MAX_BYTES = 25_000_000;
const STEPS = ["Choose a file", "Say what each column is", "See the monitoring"];

function Upload({ onDone }: { onDone: () => void }) {
  const id = useId();
  const navigate = useNavigate();
  const [text, setText] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState("");
  const preview = useMutation({ ...previewMutation() });
  return (
    <Section title="Bring in a table">
      {preview.data && text !== null && <Steps steps={STEPS} at={1} />}
      <p className="mb-4 max-w-prose text-sm text-muted">
        A CSV file with one row for each part: when it was made, and numbers measured on it. A
        result and columns such as machine or batch are optional. Up to 20,000 parts and 1,000
        signals.
      </p>
      <label htmlFor={id} className="mb-1 block text-xs text-muted">
        File
      </label>
      <input
        id={id}
        type="file"
        accept=".csv,text/csv,text/plain"
        className="text-sm file:mr-3 file:h-control file:cursor-pointer file:rounded-sm file:border file:border-control file:bg-surface file:px-3 file:text-sm file:font-medium file:text-ink file:transition-colors hover:file:border-ink"
        onChange={(event) => {
          const file = event.target.files?.[0];
          setProblem("");
          if (!file) return;
          if (file.size > MAX_BYTES) {
            setText(null);
            setProblem(
              "The file is larger than 25 MB. Split it, or leave out columns you do not need.",
            );
            return;
          }
          setName(file.name.replace(/\.[^.]+$/, ""));
          setText(null);
          file.text().then(
            (content) => {
              setText(content);
              preview.mutate({ body: { csv: content } });
            },
            () => {
              setProblem("The browser could not read this file. Choose it again.");
            },
          );
        }}
      />
      <Problem>{problem || (preview.isError && problemIn(preview.error))}</Problem>
      {preview.isPending && (
        <p role="status" className="mt-3 text-sm text-muted">
          Reading {name}…
        </p>
      )}
      {preview.data && text !== null && (
        <Mapper
          key={name}
          preview={preview.data}
          text={text}
          name={name}
          onDone={(saved) => {
            onDone();
            void navigate({ to: "/datasets/$dataset", params: { dataset: saved } });
          }}
        />
      )}
    </Section>
  );
}

function Mapper({
  preview,
  text,
  name: first,
  onDone,
}: {
  preview: Preview;
  text: string;
  name: string;
  onDone: (id: number) => void;
}) {
  const columns = preview.columns;
  const pick = (kind: ColumnGuess["kind"]) => columns.find((c) => c.kind === kind)?.name ?? "";
  const [name, setName] = useState(first);
  const [time, setTime] = useState(pick("time"));
  const numbers = columns.filter((c) => c.kind === "number" && c.name !== time);
  const [signals, setSignals] = useState<readonly string[]>(numbers.map((c) => c.name));
  const [result, setResult] = useState("");
  const [failed, setFailed] = useState("");
  const [traces, setTraces] = useState<readonly string[]>([]);
  const add = useMutation({ ...addDatasetMutation() });
  const results = columns.find((c) => c.name === result);
  const none = { value: "", label: "None" };
  const names = columns.map((c) => ({ value: c.name, label: c.name }));
  const needs = !name.trim()
    ? "Name the table."
    : !time
      ? "Choose the column that says when each part was made."
      : signals.length === 0
        ? "Choose at least one signal."
        : result !== "" && failed === "" && "Say which value means failed.";
  return (
    <form
      className="mt-6 space-y-5 border-t border-line pt-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (needs) return;
        add.mutate(
          {
            body: {
              name: name.trim(),
              csv: text,
              mapping: {
                time,
                signals: [...signals],
                result: result || null,
                failed_value: result ? failed : null,
                traces: [...traces],
              },
            },
          },
          {
            onSuccess: (saved) => {
              onDone(saved.id);
            },
          },
        );
      }}
    >
      <p className="text-sm">
        {count(preview.rows)} rows and {count(columns.length)} columns. These are guesses from what
        it holds. Correct any that are wrong.
      </p>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <TextField
          label="Name of the table"
          className="w-64"
          maxLength={120}
          value={name}
          onChange={setName}
        />
        <SelectField
          label="When each part was made"
          value={time}
          onChange={setTime}
          options={names}
        />
        <SelectField
          label="Result of testing"
          value={result}
          onChange={(next) => {
            setResult(next);
            setFailed("");
          }}
          options={[none, ...names]}
        />
        {results && (
          <SelectField
            label="This value means failed"
            value={failed}
            onChange={setFailed}
            options={results.examples.map((v) => ({ value: v, label: v }))}
          />
        )}
      </div>
      <Choose
        legend={`Signals: numbers measured on each part (${count(signals.length)} chosen)`}
        choices={numbers.map((c) => c.name).filter((c) => c !== result)}
        chosen={signals}
        onChange={setSignals}
      />
      <Choose
        legend="Traces: where each part went, such as machine, batch or crew"
        choices={columns
          .filter((c) => c.kind === "text" && c.name !== result && c.distinct <= 200)
          .map((c) => c.name)}
        chosen={traces}
        onChange={setTraces}
      />
      <Problem className="">{add.isError && problemIn(add.error)}</Problem>
      <Button type="submit" look="primary" busy={add.isPending} needs={needs}>
        Keep and monitor it
      </Button>
      <p className="max-w-prose text-sm text-muted">
        Only Monitoring is worked out. Nothing here scores parts for risk: a model would first have
        to be shown to work on this data.
      </p>
    </form>
  );
}

function Choose({
  legend,
  choices,
  chosen,
  onChange,
}: {
  legend: string;
  choices: readonly string[];
  chosen: readonly string[];
  onChange: (next: readonly string[]) => void;
}) {
  if (choices.length === 0) return null;
  return (
    <fieldset>
      <legend className="mb-2 text-xs text-muted">{legend}</legend>
      <ul className="flex max-h-40 flex-wrap gap-x-4 gap-y-1 overflow-auto text-sm">
        {choices.map((c) => (
          <li key={c}>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={chosen.includes(c)}
                onChange={(event) => {
                  onChange(event.target.checked ? [...chosen, c] : chosen.filter((x) => x !== c));
                }}
                className="size-4 accent-accent"
              />
              {c}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

const route = getRouteApi("/datasets/$dataset");

const BACK = <BackLink to="/datasets">Back to other data</BackLink>;

export function DatasetPage() {
  const { dataset } = route.useParams();
  const query = useQuery({
    ...datasetResultOptions({ path: { dataset } }),
    refetchInterval: ({ state }) =>
      state.data && (state.data.status === "waiting" || state.data.status === "working")
        ? 3000
        : false,
  });
  return (
    <>
      {!query.data && <p className="mb-6">{BACK}</p>}
      <Result query={query} what="the table" height={[2630, 2750]}>
        {(data) => <Loaded data={data} />}
      </Result>
    </>
  );
}

function Loaded({ data }: { data: DatasetResult }) {
  const queries = useQueryClient();
  const navigate = useNavigate();
  const again = useMutation({
    ...workAgainMutation(),
    onSuccess: () => queries.invalidateQueries(),
  });
  const remove = useMutation({
    ...removeDatasetMutation(),
    onSuccess: () => {
      tell(`${data.name} deleted`);
      void queries.invalidateQueries({ queryKey: datasetsQueryKey() });
      return navigate({ to: "/datasets" });
    },
  });
  const { result } = data;
  const working = data.status === "waiting" || data.status === "working";
  return (
    <>
      <PageHeader
        title={data.name}
        back={BACK}
        actions={
          <>
            <Remove
              what={data.name}
              busy={remove.isPending}
              onConfirm={() => {
                remove.mutate({ path: { dataset: data.id } });
              }}
            >
              This copy and everything worked out from it are deleted for good. The file it came
              from is not touched.
            </Remove>
            <Button
              busy={again.isPending}
              disabled={working}
              onClick={() => {
                again.mutate({ path: { dataset: data.id } });
              }}
            >
              Work it out again
            </Button>
          </>
        }
        badge={data.origin === "simulated" ? <NotReal kind="Simulated" /> : undefined}
      >
        {count(data.parts)} parts and {count(data.signals)} signals. {STATUS[data.status]}.
        {data.origin === "live" &&
          ` Last part received ${data.received_at ? stamp(data.received_at) : "never"}. ${count(data.late)} came late and ${count(data.repeated)} were sent twice.`}
      </PageHeader>
      {data.notes.length > 0 && (
        <ul className="mb-6 max-w-prose list-disc space-y-1 pl-5 text-sm">
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {data.status === "failed" && (
        <div className="mb-8">
          <Failed title="This table could not be worked out">{data.detail}</Failed>
        </div>
      )}
      <Problem className="mb-6">
        {(again.isError && problemIn(again.error)) || (remove.isError && problemIn(remove.error))}
      </Problem>
      {working && (
        <div role="status" className="max-w-prose">
          <Steps steps={STEPS} at={2} />
          <p>
            {data.status === "waiting"
              ? "Waiting for another table to finish."
              : "Finding shifts, dates and families in this table."}
          </p>
          <p className="mt-2 text-sm text-muted">
            The results appear here by themselves. You can leave this page in the meantime.
          </p>
        </div>
      )}
      {result ? <Monitoring id={data.id} result={result as unknown as Monitored} /> : null}
    </>
  );
}

/** What mqi.plant.anything works out. Kept loose in the API, because every table differs. */
interface Monitored {
  parts: number;
  usable: number;
  has_results: boolean;
  threshold: number;
  families: number;
  periods: {
    period: number;
    parts: number;
    failures: number;
    rate: number;
    low: number;
    high: number;
    start: string;
    end: string;
  }[];
  shifts: {
    period: number;
    shifted: number;
    compared: number;
    expected: { value: number; low: number; high: number } | null;
  }[];
  rows: {
    signal: string;
    missing: number;
    median: (number | null)[];
    shift_index: (number | null)[];
    shifted: boolean[];
    readings_shifted: boolean[];
    measuring_changed: boolean[];
  }[];
  events: { part: number; date: string; families: number; limit: number; readings: string[] }[];
  in_common: {
    trace: string;
    value: string;
    parts: number;
    failures: number;
    rate: number;
    rate_elsewhere: number;
    q: number;
  }[];
}

function Monitoring({ id, result }: { id: number; result: Monitored }) {
  const { periods, shifts, rows, events, threshold } = result;
  const [column, setColumn] = useState(0);
  const [row, setRow] = useState(periods.length - 1);
  const signal = rows[column]?.signal ?? "";
  const rates = useMemo(() => rateOption(periods, row), [periods, row]);
  const moved = useMemo(
    () =>
      barOption(
        shifts.map((s) => ({ name: periodName(s.period), value: s.shifted, strong: true })),
        (v) => `${count(v)} signals shifted`,
      ),
    [shifts],
  );
  const cells = useMemo(
    () => rows.map((r) => r.shift_index.map((v, p) => (v === null ? null : r.shifted[p] ? v : 0))),
    [rows],
  );
  const steps = useMemo(() => shiftSteps(threshold), [threshold]);
  const picked = rows[column];
  return (
    <>
      {result.has_results && (
        <Section title="Failures">
          <Chart
            title="Failure rate by period"
            summary={`Between ${percent(Math.min(...periods.map((p) => p.rate)))} and ${percent(Math.max(...periods.map((p) => p.rate)))} of parts failed.`}
            height={240}
            option={rates}
            onPick={setRow}
            table={
              <SimpleTable
                head={["Period", "Parts", "Failed", "Rate"]}
                rows={periods.map((p) => [
                  periodName(p.period),
                  count(p.parts),
                  count(p.failures),
                  `${percent(p.rate)} (${percent(p.low)} to ${percent(p.high)})`,
                ])}
              />
            }
          />
        </Section>
      )}
      <Section title="Shifts">
        <Chart
          title="Signals that shifted, by period"
          summary={shifts
            .map((s) => `${periodName(s.period)}: ${count(s.shifted)} of ${count(s.compared)}`)
            .join(". ")}
          height={220}
          option={moved}
          table={
            <SimpleTable
              head={["Period", "Shifted", "Expected anyway"]}
              rows={shifts.map((s) => [
                periodName(s.period),
                `${count(s.shifted)} of ${count(s.compared)}`,
                s.expected
                  ? `${count(Math.round(s.expected.value))} (${count(Math.round(s.expected.low))} to ${count(Math.round(s.expected.high))})`
                  : "too little history",
              ])}
            />
          }
        />
        <div className="mt-8">
          <Heat
            label="Shift of every signal in every period"
            cells={cells}
            rowNames={periods.map((p) => `${periodName(p.period)}, ${day(p.start)}`)}
            steps={steps}
            describe={(c, p) => {
              const r = rows[c];
              const v = r?.shift_index[p];
              return r
                ? `${r.signal}, ${periodName(p).toLowerCase()}, ${v === null || v === undefined ? "nothing to compare with" : `${r.shifted[p] ? "shifted" : "did not shift"}, index ${fixed(v, 2)}`}`
                : "";
            }}
            column={column}
            row={row}
            onSelect={(c, p) => {
              setColumn(c);
              setRow(p);
            }}
          />
        </div>
        {picked && row > 0 && (
          <p className="mt-3 text-sm">
            {picked.signal} in {periodName(row).toLowerCase()}:{" "}
            {KIND_NAMES[
              shiftKind({
                shifted: picked.shifted[row] ?? null,
                readings_shifted: picked.readings_shifted[row] ?? null,
                measuring_changed: picked.measuring_changed[row] ?? null,
              })
            ].toLowerCase()}
            . {percent(picked.missing)} of parts have no reading.
          </p>
        )}
      </Section>
      <Section title="Dates that stand out">
        {events.length === 0 ? (
          <p className="text-sm text-muted">No date gathers more changes than chance would.</p>
        ) : (
          <SimpleTable
            head={["Around", "From part", "Families", "Needed"]}
            rows={events.map((e) => [
              day(e.date),
              count(e.part),
              count(e.families),
              count(e.limit),
            ])}
          />
        )}
        <p className="mt-2 text-sm text-muted">
          Signals form {count(result.families)} families that move together.
        </p>
      </Section>
      {result.in_common.length > 0 && (
        <Section title="What failed parts have in common">
          <SimpleTable
            head={["Trace", "Value", "Parts", "Failed here", "Elsewhere", "Adjusted p"]}
            rows={result.in_common
              .slice(0, 15)
              .map((r) => [
                r.trace,
                r.value,
                count(r.parts),
                percent(r.rate),
                percent(r.rate_elsewhere),
                r.q < 0.001 ? "below 0.001" : fixed(r.q, 3),
              ])}
            save={{
              title: "What failed parts have in common",
              summary: "Compared within periods.",
            }}
          />
          <p className="mt-3 max-w-prose text-sm text-muted">
            Parts are compared only with others from the same period, because a machine and a week
            often go together. A shared machine can still be a shared material or crew. This lists;
            it does not explain.
          </p>
        </Section>
      )}
      <Section title="One signal">
        <SelectField
          label="Signal"
          value={signal}
          onChange={(next) => {
            setColumn(
              Math.max(
                0,
                rows.findIndex((r) => r.signal === next),
              ),
            );
          }}
          options={rows.map((r) => ({ value: r.signal, label: r.signal }))}
        />
        <div className="mt-4">
          <Series id={id} signal={signal} />
        </div>
      </Section>
    </>
  );
}

function Series({ id, signal }: { id: number; signal: string }) {
  const query = useQuery(datasetSignalOptions({ path: { dataset: id, signal } }));
  const option = useMemo(
    () =>
      linesOption(
        [
          {
            name: signal,
            look: "grey",
            dots: true,
            points: (query.data?.points ?? []).map(([, at, value]) => [
              asDate(at).getTime(),
              value,
            ]),
          },
        ],
        { x: (v) => day(new Date(v).toISOString()), y: reading, time: true },
      ),
    [query.data, signal],
  );
  return (
    <Result query={query} what={signal} height={260}>
      {(series) => (
        <Chart
          title={`${signal} over time`}
          summary={`${count(series.points.length)} readings.`}
          height={260}
          option={option}
          dense
          table={
            <SimpleTable
              head={["Part", "Reading"]}
              rows={series.points.slice(0, 200).map(([part, , value]) => [part, reading(value)])}
            />
          }
        />
      )}
    </Result>
  );
}
