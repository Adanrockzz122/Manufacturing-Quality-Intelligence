import { getRouteApi } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";

import { Chart } from "../charts/Chart";
import { rateOption, shiftOption } from "../charts/options";
import { count, day, fixed, percent } from "../lib/format";
import type { Steps } from "../strip/layout";
import { SignalStrip } from "../strip/SignalStrip";
import { Button } from "../ui/Button";
import { columnsFor, DataTable } from "../ui/DataTable";
import { ChoiceField, RangeField, SearchField, SelectField, SwitchField } from "../ui/filters";
import { HoldoutResult } from "../ui/HoldoutResult";
import { Experimental, NotReal, Term } from "../ui/labels";
import { PageHeader, Section } from "../ui/page";
import { Empty, Failed, Loading } from "../ui/states";
import {
  CAUTION,
  PART_A,
  PART_B,
  PERIODS,
  PROCESS,
  SHIFTS,
  SIGNALS,
  type SampleSignal,
} from "./sample";
import { SORTS, type GallerySearch } from "./search";

const SHIFT_STEPS: Steps = [0.1, 0.2, 0.35, 0.5];
const SPREAD_STEPS: Steps = [1, 2, 3, 5];

const describeShift = (value: number) => `shift of ${fixed(value, 2)}`;
const describeSpread = (value: number) =>
  `${fixed(Math.abs(value), 1)} spreads ${value < 0 ? "below" : "above"} usual`;

const column = columnsFor<SampleSignal>();
const COLUMNS = [
  column.accessor("signal", {
    header: "Signal",
    cell: ({ getValue }) => <span className="font-mono">{getValue()}</span>,
  }),
  column.accessor("shift", { header: "Shift", cell: ({ getValue }) => fixed(getValue(), 2) }),
  column.accessor((row) => row.effect ?? undefined, {
    id: "effect",
    header: "Pass/fail AUC",
    sortUndefined: "last",
    cell: ({ getValue }) => {
      const value = getValue();
      return value === undefined ? <span className="text-muted">constant</span> : fixed(value, 3);
    },
  }),
  column.accessor("missing", {
    header: "Not measured",
    cell: ({ getValue }) => percent(getValue()),
  }),
];
const NUMERIC = new Set(["shift", "effect", "missing"]);

const RATE_OPTION = rateOption(PERIODS);
const SHIFT_OPTION = shiftOption(SHIFTS);
const route = getRouteApi("/gallery");

export function Gallery() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<GallerySearch>) =>
    void navigate({ search: { ...search, ...change }, replace: true, resetScroll: false });
  const selected = search.signal - 1;
  const select = (index: number) => {
    set({ signal: index + 1 });
  };

  return (
    <>
      <PageHeader title="Design gallery" badge={<NotReal kind="Synthetic" />}>
        Every part of the interface, on made-up data. The one real figure is the model&rsquo;s
        result on later production.
      </PageHeader>

      <Section title="Signal strip">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <p className="max-w-prose text-sm text-muted">
            One tick per signal, in file order. Colour and height both show distance from usual.
            Select a tick, or use the arrow keys.
          </p>
          <ChoiceField
            label="Show"
            value={search.view}
            onChange={(view) => {
              set({ view });
            }}
            options={[
              { value: "process", label: "Whole process" },
              { value: "part", label: "Two parts" },
            ]}
          />
        </div>
        {search.view === "process" ? (
          <SignalStrip
            label="Shift of each signal in the latest period"
            signals={PROCESS}
            steps={SHIFT_STEPS}
            describe={describeShift}
            selected={selected}
            onSelect={select}
          />
        ) : (
          <div className="space-y-6">
            {[
              { part: "Part 1204", signals: PART_A },
              { part: "Part 1391", signals: PART_B },
            ].map(({ part, signals }) => (
              <div key={part}>
                <h3 className="mb-1 font-medium">{part}</h3>
                <SignalStrip
                  label={`${part}: distance of each signal from usual`}
                  signals={signals}
                  steps={SPREAD_STEPS}
                  describe={describeSpread}
                  selected={selected}
                  onSelect={select}
                />
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Charts">
        <div className="grid gap-x-10 gap-y-8 xl:grid-cols-[3fr_2fr]">
          <Chart
            title="Failure rate by period"
            summary="It falls from 13.3% to 3.1%, rises again to 9.2%, and ends at 2.6%."
            height={280}
            option={RATE_OPTION}
            table={
              <SimpleTable
                head={["Starts", "Parts", "Failed", "Rate", "95% interval"]}
                rows={PERIODS.map((p) => [
                  day(p.start),
                  count(p.parts),
                  count(p.failures),
                  percent(p.rate),
                  `${percent(p.low)} to ${percent(p.high)}`,
                ])}
              />
            }
          />
          <Chart
            title="Signals that shifted"
            summary="Between 23% and 43% of signals shift in every period."
            height={280}
            option={SHIFT_OPTION}
            table={
              <SimpleTable
                head={["Period", "Shifted", "Compared", "Share"]}
                rows={SHIFTS.map((s) => [
                  count(s.period + 1),
                  count(s.shifted),
                  count(s.compared),
                  percent(s.shifted / s.compared),
                ])}
              />
            }
          />
        </div>
      </Section>

      <SignalTable search={search} set={set} />
      <ScoreSection />
      <States />
      <Foundations />
    </>
  );
}

function SignalTable({
  search,
  set,
}: {
  search: GallerySearch;
  set: (change: Partial<GallerySearch>) => void;
}) {
  const { find, shiftedOnly } = search;
  const rows = useMemo(
    () =>
      SIGNALS.filter(
        (s) => s.signal.includes(find.trim().toUpperCase()) && (!shiftedOnly || s.shift >= 0.2),
      ),
    [find, shiftedOnly],
  );
  return (
    <Section title="Table and filters">
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <SearchField
          label="Find a signal"
          value={find}
          placeholder="S060"
          onChange={(value) => {
            set({ find: value });
          }}
        />
        <SelectField
          label="Density"
          value={search.compact ? "compact" : "regular"}
          onChange={(density) => {
            set({ compact: density === "compact" });
          }}
          options={[
            { value: "regular", label: "Regular rows" },
            { value: "compact", label: "Compact rows" },
          ]}
        />
        <SwitchField
          label="Shifted only"
          value={shiftedOnly}
          onChange={(value) => {
            set({ shiftedOnly: value });
          }}
        />
        <p className="flex h-8 items-center text-sm text-muted" role="status">
          {count(rows.length)} of {count(SIGNALS.length)} signals
        </p>
      </div>
      <DataTable
        caption="Signals"
        columns={COLUMNS}
        rows={rows}
        rowId={(row) => row.signal}
        numeric={NUMERIC}
        compact={search.compact}
        selected={SIGNALS[search.signal - 1]?.signal}
        sort={{ column: search.sort, descending: search.descending }}
        onSort={({ column: id, descending }) => {
          const sort = SORTS.find((name) => name === id);
          if (sort) set({ sort, descending });
        }}
        empty={
          <Empty
            title="No signal matches"
            action={{
              label: "Clear filters",
              run: () => {
                set({ find: "", shiftedOnly: false });
              },
            }}
          >
            Names run from S001 to S590.
          </Empty>
        }
      />
    </Section>
  );
}

function ScoreSection() {
  const [capacity, setCapacity] = useState(20);
  return (
    <Section title="Risk scores" badge={<Experimental />}>
      <HoldoutResult caution={CAUTION} />
      <div className="mt-6 flex flex-wrap items-end gap-x-10 gap-y-6">
        <RangeField
          label="Parts inspected"
          value={capacity}
          onChange={setCapacity}
          min={5}
          max={50}
          step={5}
          format={(value) => `${value}%`}
        />
        <div>
          <p className="flex items-center gap-2 text-sm text-muted">
            Saving per 1,000 parts <NotReal kind="Simulated" />
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            −£{count(capacity * 35)}{" "}
            <span className="text-sm font-normal text-muted">
              (−£{count(capacity * 78)} to £{count(capacity * 12)})
            </span>
          </p>
        </div>
        <p className="text-sm">
          <Term meaning="The share of all failures that an inspection policy would catch.">
            Recall
          </Term>{" "}
          and other terms explain themselves.
        </p>
      </div>
    </Section>
  );
}

function States() {
  const [attempts, setAttempts] = useState(0);
  return (
    <Section title="Loading, empty and failed">
      <div className="grid gap-8 md:grid-cols-3">
        <Loading label="Loading signals" height={96} />
        <Empty title="No scores for these parts">
          They were used to train the first model, so any score would flatter it.
        </Empty>
        <Failed
          title="Results could not be loaded"
          action={{
            label: "Try again",
            run: () => {
              setAttempts(attempts + 1);
            },
          }}
        >
          Check that the API is running.{attempts > 0 && ` Tried again ${attempts} times.`}
        </Failed>
      </div>
    </Section>
  );
}

const SWATCHES = [
  ["bg-bg", "Page"],
  ["bg-surface", "Surface"],
  ["bg-line", "Rule"],
  ["bg-muted", "Muted"],
  ["bg-ink", "Ink"],
  ["bg-accent", "Accent"],
  ["bg-shift-0", "Usual"],
  ["bg-shift-1", "Shift 1"],
  ["bg-shift-2", "Shift 2"],
  ["bg-shift-3", "Shift 3"],
  ["bg-shift-4", "Shift 4"],
] as const;

function Foundations() {
  return (
    <Section title="Type, colour and buttons">
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xl font-semibold tracking-tight">Page title, 28</p>
          <p className="text-lg font-semibold">Key figure, 20</p>
          <p className="text-md font-semibold">Section title, 16</p>
          <p>Body text, 14</p>
          <p className="text-sm text-muted">Tables and notes, 13</p>
          <p className="font-mono">S060, part 1204</p>
          <div className="flex gap-3 pt-2">
            <Button look="primary">Save scenario</Button>
            <Button>Export</Button>
            <Button disabled>Export</Button>
          </div>
        </div>
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {SWATCHES.map(([swatch, label]) => (
            <li key={swatch} className="text-xs text-muted">
              <span className={`mb-1 block h-10 rounded-xs border border-line ${swatch}`} />
              {label}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

function SimpleTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table className="w-full text-sm tabular-nums">
      <thead>
        <tr>
          {head.map((label) => (
            <th
              key={label}
              scope="col"
              className="border-b border-line py-1.5 text-left font-medium"
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} className="border-b border-line last:border-0">
            {row.map((cell, position) => (
              <td key={head[position]} className="py-1.5 pr-4 whitespace-nowrap">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
