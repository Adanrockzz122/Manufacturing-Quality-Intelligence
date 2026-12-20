import { Link } from "@tanstack/react-router";

import type { LinksCheck, Signal } from "../../api/client";
import { count, fixed, percent, periodName, signed } from "../../lib/format";
import { columnsFor, DataTable } from "../../ui/DataTable";
import { ChoiceField, SearchField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { Section } from "../../ui/page";
import { Sparkline } from "../../ui/Sparkline";
import { Empty } from "../../ui/states";
import { COLUMNS as SORTABLE, type SignalsSearch } from "../search";
import { KIND_NAMES, linksLasted, type ShiftKind } from "../words";

export interface SignalRow extends Signal {
  /** In the chosen period. Empty if there was nothing to compare with. */
  shift: number | null;
  shifted: boolean;
  kind: ShiftKind;
  /** The median in each period, once known. */
  medians: readonly (number | null)[] | undefined;
  /** How much each part resembles the one before. */
  likeness: number | null;
}

export const filterRows = (rows: readonly SignalRow[], { find, only }: SignalsSearch) =>
  rows.filter(
    (row) =>
      row.signal.includes(find.trim().toUpperCase()) &&
      (only === "all" || (only === "shifted" ? row.shifted : row.linked)),
  );

/** The same order as the table's own, for stepping through it. */
export function sortRows(rows: readonly SignalRow[], { sort, descending }: SignalsSearch) {
  if (sort === "signal")
    return rows.toSorted((a, b) => a.signal.localeCompare(b.signal) * (descending ? -1 : 1));
  const value = (row: SignalRow) =>
    ({
      shift: row.shift,
      effect: row.effect === null ? null : Math.abs(row.effect - 0.5),
      trend: row.time_correlation === null ? null : Math.abs(row.time_correlation),
      likeness: row.likeness,
      missing: row.missing,
    })[sort];
  return rows.toSorted((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return descending ? y - x : x - y;
  });
}

const none = (text: string) => <span className="text-muted">{text}</span>;

const column = columnsFor<SignalRow>();
const COLUMNS = [
  column.accessor("signal", {
    header: "Signal",
    cell: ({ getValue }) => (
      <Link
        from="/signals"
        to="/signals"
        search={(old) => ({ ...old, signal: getValue() })}
        hash="signal"
        className={`font-mono ${LINK}`}
      >
        {getValue()}
      </Link>
    ),
  }),
  column.accessor((row) => row.shift ?? undefined, {
    id: "shift",
    header: "Shift index",
    sortUndefined: "last",
    cell: ({ row }) => {
      const { shift, shifted } = row.original;
      if (shift === null) return none("none");
      return shifted ? (
        <span>
          <span className="text-muted">{KIND_NAMES[row.original.kind].toLowerCase()}</span>{" "}
          <span className="font-medium">{fixed(shift, 2)}</span>
        </span>
      ) : (
        none(fixed(shift, 2))
      );
    },
  }),
  // Sorted by distance from no difference, because both directions matter equally.
  column.accessor((row) => (row.effect === null ? undefined : Math.abs(row.effect - 0.5)), {
    id: "effect",
    header: "Failed against passed",
    sortUndefined: "last",
    cell: ({ row }) => {
      const { effect, linked } = row.original;
      if (effect === null) return none("never changes");
      if (!linked) return none(`unclear, ${fixed(effect, 3)}`);
      return (
        <span className="font-medium">
          {effect > 0.5 ? "higher" : "lower"}, {fixed(effect, 3)}
        </span>
      );
    },
  }),
  column.accessor(
    (row) => (row.time_correlation === null ? undefined : Math.abs(row.time_correlation)),
    {
      id: "trend",
      header: "Trend over time",
      sortUndefined: "last",
      cell: ({ row }) => {
        const trend = row.original.time_correlation;
        if (trend === null) return none("none");
        return signed(trend);
      },
    },
  ),
  column.display({
    id: "shape",
    header: "Median by period",
    cell: ({ row }) => <Sparkline values={row.original.medians} />,
  }),
  column.accessor((row) => row.likeness ?? undefined, {
    id: "likeness",
    header: "Likeness",
    sortUndefined: "last",
    cell: ({ row }) =>
      row.original.likeness === null ? none("none") : fixed(row.original.likeness, 2),
  }),
  column.accessor("missing", {
    header: "Not measured",
    cell: ({ getValue }) => percent(getValue()),
  }),
];
const NUMERIC = new Set(["shift", "effect", "trend", "likeness", "missing"]);

interface Props {
  rows: readonly SignalRow[];
  /** Those that pass the filters. */
  shown: readonly SignalRow[];
  lasted: LinksCheck;
  period: number;
  search: SignalsSearch;
  set: (change: Partial<SignalsSearch>) => void;
}

export function SignalTable({ rows, shown, lasted, period, search, set }: Props) {
  const { find, only } = search;
  return (
    <Section title="Compare signals">
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <SearchField
          label="Name contains"
          value={find}
          placeholder="S060"
          onChange={(value) => {
            set({ find: value });
          }}
        />
        <ChoiceField
          label="Show"
          value={only}
          onChange={(value) => {
            set({ only: value });
          }}
          options={[
            { value: "all", label: "All" },
            { value: "shifted", label: "Shifted" },
            { value: "linked", label: "Differed in failed parts" },
          ]}
        />
        <p className="flex h-control items-center text-sm text-muted" role="status">
          {count(shown.length)} of {count(rows.length)} signals
        </p>
      </div>
      <DataTable
        caption={`Signals, with their shift in ${periodName(period).toLowerCase()}`}
        columns={COLUMNS}
        rows={shown}
        rowId={(row) => row.signal}
        numeric={NUMERIC}
        selected={search.signal}
        sort={{ column: search.sort, descending: search.descending }}
        onSort={({ column: id, descending }) => {
          const sort = SORTABLE.find((name) => name === id);
          if (sort) set({ sort, descending });
        }}
        empty={
          <Empty
            title="No signal matches"
            action={{
              label: "Clear filters",
              run: () => {
                set({ find: "", only: "all" });
              },
            }}
          >
            Names run from S001 to S590.
          </Empty>
        }
      />
      {only === "linked" && <p className="mt-3 max-w-prose text-sm">{linksLasted(lasted)}</p>}
      <p className="mt-3 max-w-prose text-sm text-muted">
        Shifts are for {periodName(period).toLowerCase()}. Failed parts are compared only with
        passed parts from the same period. A difference marked unclear could be chance, given how
        many signals were tested.
      </p>
    </Section>
  );
}
