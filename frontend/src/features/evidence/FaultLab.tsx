import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";

import type { League, PlantedFault } from "../../api/client";
import { leagueOptions, plantedFaultOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { linesOption, type Line } from "../../charts/lines";
import { count, fixed, percent, reading } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ChoiceField, RangeField, SelectField } from "../../ui/filters";
import { NotReal } from "../../ui/labels";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SignalField } from "../../ui/SignalField";
import { SimpleTable } from "../../ui/SimpleTable";
import { FAULTS, SIZES, type LabSearch } from "./search";

const route = getRouteApi("/lab");
const NAMES = { step: "Step", slope: "Slope", noise: "More noise", stuck: "Stuck sensor" };
const SIZE_WORDS: Record<LabSearch["fault"], (size: number) => string> = {
  step: (v) => `${fixed(v, 2)} spreads`,
  slope: (v) => `${fixed(v, 2)} spreads by the end`,
  noise: (v) => `${fixed(v, 2)} times the spread`,
  stuck: (v) => `${percent(v)} of parts`,
};

export function FaultLab() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<LabSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const { signal, fault, size, at, draw } = search;
  const planted = useQuery({
    ...plantedFaultOptions({ path: { signal }, query: { fault, size, at, seed: draw } }),
    placeholderData: keepPreviousData,
  });
  const league = useQuery(leagueOptions());
  return (
    <>
      <PageHeader title="Fault lab" badge={<NotReal kind="Synthetic" />}>
        How good is the monitoring? In real data nobody knows what truly changed. So plant a change,
        and see whether it is found.
      </PageHeader>
      <Section title="Plant one yourself">
        <div className="mb-6 flex flex-wrap items-end gap-x-8 gap-y-4">
          <SignalField
            label="Made from"
            value={signal}
            onChange={(next) => {
              set({ signal: next });
            }}
          />
          <ChoiceField
            label="Fault"
            value={fault}
            onChange={(next) => {
              set({ fault: next, size: SIZES[next][2] });
            }}
            options={FAULTS.map((value) => ({ value, label: NAMES[value] }))}
          />
          <SelectField
            label="Size"
            value={String(size)}
            onChange={(next) => {
              set({ size: Number(next) });
            }}
            options={SIZES[fault].map((v) => ({ value: String(v), label: SIZE_WORDS[fault](v) }))}
          />
          <RangeField
            label="From part"
            min={100}
            max={700}
            step={50}
            value={at}
            onChange={(next) => {
              set({ at: next });
            }}
            format={String}
          />
          <Button
            onClick={() => {
              set({ draw: draw + 1 });
            }}
          >
            Try again with another draw
          </Button>
        </div>
        <Result query={planted} what="the planted fault" height={[420, 505]}>
          {(data) => <Planted data={data} />}
        </Result>
      </Section>
      <Section title="Six methods on the same faults">
        <Result query={league} what="the comparison" height={[860, 950]}>
          {(data) => <Table league={data} search={search} set={set} />}
        </Result>
      </Section>
    </>
  );
}

function Planted({ data }: { data: PlantedFault }) {
  const option = useMemo(
    () =>
      linesOption(
        [
          {
            name: "Reading",
            look: "grey",
            dots: true,
            points: data.values.map((value, index) => [index + 1, value]),
          },
        ],
        {
          x: (v) => String(Math.round(v)),
          y: reading,
          marks: [
            { x: data.planted_at, name: "Planted" },
            ...(data.found_at === null ? [] : [{ x: data.found_at, name: "Found" }]),
          ],
        },
      ),
    [data],
  );
  const summary =
    data.found_at === null
      ? `Not found. The strongest change lies at part ${count(data.strongest_at)}, but the same parts in another order do as much with probability ${fixed(data.p, 2)}.`
      : `Found at part ${count(data.found_at)}, ${count(Math.abs(data.found_at - data.planted_at))} parts from where it was planted.`;
  return (
    <div className="border border-dashed border-ink p-5">
      <p className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <NotReal kind="Synthetic" />
        <span role="status">{summary}</span>
      </p>
      <Chart
        title={`${data.signal}, with a planted change`}
        summary={summary}
        height={260}
        option={option}
        dense
        table={
          <SimpleTable
            head={["Part", "Reading"]}
            rows={data.values
              .filter((_, i) => i % 20 === 0)
              .map((v, i) => [i * 20 + 1, reading(v)])}
          />
        }
      />
      <p className="mt-3 max-w-prose text-sm text-muted">
        The background is made of real runs of {data.signal} in a random order. It varies like the
        real signal, but holds no lasting change of its own.
      </p>
    </div>
  );
}

const LOOKS: Partial<Record<string, Pick<Line, "look" | "dashed">>> = {
  "Stability index": { look: "accent" },
  "Rank shift": { look: "ink" },
  "Change of spread": { look: "ink", dashed: true },
  "Kolmogorov-Smirnov": { look: "muted" },
  EWMA: { look: "muted", dashed: true },
  "Energy distance": { look: "grey" },
};

const EDGES: Record<NonNullable<Line["look"]>, string> = {
  ink: "border-ink",
  muted: "border-muted",
  accent: "border-accent",
  grey: "border-shift-0",
  shift: "border-shift-3",
};

function Table({
  league,
  search,
  set,
}: {
  league: League;
  search: LabSearch;
  set: (change: Partial<LabSearch>) => void;
}) {
  const { results, false_alarms: alarms } = league;
  const { fault, size } = search;
  const rows = results.filter((r) => r.fault === fault && r.size === size);
  const windows = [...new Set(rows.map((r) => r.parts))].toSorted((a, b) => a - b);
  const names = alarms.map((a) => a.detector);
  const cell = (name: string, parts: number) =>
    rows.find((r) => r.detector === name && r.parts === parts);
  const option = useMemo(
    () =>
      linesOption(
        names.map((name) => ({
          name,
          ...LOOKS[name],
          points: windows.map((w) => [w, cell(name, w)?.found ?? null]),
        })),
        {
          x: (v) => `${Math.round(v)} parts`,
          y: (v) => `${Math.round(v * 100)}%`,
          min: 0,
          max: 1,
          zero: true,
          marks: [{ y: league.rate, name: "By chance" }],
        },
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- everything follows from these
    [league, fault, size],
  );
  return (
    <>
      <p className="mb-5 max-w-prose text-sm text-muted">
        {NAMES[fault]}, {SIZE_WORDS[fault](size)}, as chosen above. {league.faults[fault]}. Each
        figure is the share of {count(league.trials)} planted faults that were found, in{" "}
        {count(league.signals)} signals, when every method is allowed {percent(league.rate)} false
        alarms.
      </p>
      <div className="mb-5">
        <ChoiceField
          label="Fault"
          value={fault}
          onChange={(next) => {
            set({ fault: next, size: SIZES[next][2] });
          }}
          options={FAULTS.map((value) => ({ value, label: NAMES[value] }))}
        />
      </div>
      <Chart
        title="Faults found, by parts seen since the change"
        summary={windows
          .slice(-1)
          .map(
            (w) =>
              `After ${w} parts: ${names.map((n) => `${n} ${percent(cell(n, w)?.found ?? 0)}`).join(", ")}.`,
          )
          .join("")}
        height={280}
        option={option}
        table={<p className="text-sm">The table below holds the same numbers.</p>}
      />
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted" aria-hidden="true">
        {names.map((name) => (
          <li key={name} className="flex items-center gap-1.5">
            <span
              className={`w-5 border-t-2 ${EDGES[LOOKS[name]?.look ?? "ink"]} ${LOOKS[name]?.dashed ? "border-dashed" : ""}`}
            />
            {name}
          </li>
        ))}
      </ul>
      <div className="mt-6">
        <SimpleTable
          head={["Method", ...windows.map((w) => `After ${w} parts`), "False alarms"]}
          rows={names.map((name) => [
            name === "Stability index" ? <strong key="name">{name}, in use</strong> : name,
            ...windows.map((w) => {
              const r = cell(name, w);
              return r ? `${percent(r.found)} (${percent(r.low)} to ${percent(r.high)})` : "";
            }),
            percent(alarms.find((a) => a.detector === name)?.rate ?? 0),
          ])}
          save={{
            title: "Faults found by each method",
            summary: `${NAMES[fault]}, ${SIZE_WORDS[fault](size)}. Semi-synthetic.`,
          }}
        />
      </div>
      <p className="mt-4 max-w-prose text-sm text-muted">
        Over all faults and sizes, no method beat the one in use in most of the cases that count, so
        it stays. A method can only be judged on the faults that someone thought of planting.
      </p>
    </>
  );
}
