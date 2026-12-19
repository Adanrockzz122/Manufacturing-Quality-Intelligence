import { useQueries } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useMemo } from "react";

import type { DriftMap, Family, PeriodRate } from "../../api/client";
import {
  driftMapOptions,
  driftOptions,
  signalFamiliesOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { count, day, fixed, percent, periodName } from "../../lib/format";
import { ChoiceField, SelectField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { problemIn } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Failed, Loading } from "../../ui/states";
import type { DriftSearch } from "../search";
import { KIND_NAMES, shiftKind, shiftSteps } from "../words";
import { Heat } from "./Heat";

const route = getRouteApi("/drift");

export function Drift() {
  const results = useQueries({
    queries: [driftMapOptions(), driftOptions(), signalFamiliesOptions()],
  });
  const [map, drift, families] = results;
  const failed = results.find((query) => query.isError);
  return (
    <>
      <PageHeader title="Drift map">
        Every signal in every period, in one picture. Colour shows how far a signal had moved from
        everything before.
      </PageHeader>
      {failed ? (
        <Failed
          title="Could not load the map"
          action={{ label: "Try again", run: () => void failed.refetch() }}
        >
          {problemIn(failed.error)}
        </Failed>
      ) : map.isSuccess && drift.isSuccess && families.isSuccess ? (
        <Loaded map={map.data} periods={drift.data.periods} families={families.data.families} />
      ) : (
        <Loading label="Loading the drift map" height={[1040, 1160]} />
      )}
    </>
  );
}

function Loaded({
  map,
  periods,
  families,
}: {
  map: DriftMap;
  periods: readonly PeriodRate[];
  families: readonly Family[];
}) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<DriftSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });

  const rows = useMemo(() => {
    if (search.order === "file") return map.signals;
    const place = new Map(families.flatMap((f) => f.signals).map((signal, i) => [signal, i]));
    const at = (signal: string) => place.get(signal) ?? Number.MAX_SAFE_INTEGER;
    return map.signals.toSorted((a, b) => at(a.signal) - at(b.signal));
  }, [map, families, search.order]);
  const cells = useMemo(
    () =>
      rows.map((row) =>
        row.shift_index.map((index, period) => {
          const wanted =
            search.show === "all" ||
            (search.show === "readings" ? row.readings_shifted : row.measuring_changed)[period];
          return index === null ? null : wanted && row.shifted[period] ? index : 0;
        }),
      ),
    [rows, search.show],
  );
  const steps = useMemo(() => shiftSteps(map.threshold), [map]);

  const last = periods.length - 1;
  const period = Math.min((search.period ?? last + 1) - 1, last);
  const column = Math.max(
    0,
    rows.findIndex((row) => row.signal === search.signal),
  );
  const row = rows[column];
  const kindAt = (at: number) =>
    row
      ? shiftKind({
          shifted: row.shifted[at] ?? null,
          readings_shifted: row.readings_shifted[at] ?? null,
          measuring_changed: row.measuring_changed[at] ?? null,
        })
      : "none";
  const describe = (c: number, p: number) => {
    const item = rows[c];
    const index = item?.shift_index[p];
    if (!item || index === undefined) return "";
    const state =
      index === null
        ? "nothing to compare with"
        : `${item.shifted[p] ? "shifted" : "did not shift"}, index ${fixed(index, 2)}`;
    return `${item.signal}, ${periodName(p).toLowerCase()}, ${state}`;
  };

  return (
    <>
      <Section title="Shifts by signal and period">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <ChoiceField
            label="Show"
            value={search.show}
            onChange={(show) => {
              set({ show });
            }}
            options={[
              { value: "all", label: "All shifts" },
              { value: "readings", label: "Readings" },
              { value: "measuring", label: "Measuring" },
            ]}
          />
          <ChoiceField
            label="Order signals by"
            value={search.order}
            onChange={(order) => {
              set({ order });
            }}
            options={[
              { value: "file", label: "File" },
              { value: "family", label: "Family" },
            ]}
          />
          <SelectField
            label="Period"
            value={String(period)}
            onChange={(value) => {
              set({ period: Number(value) + 1 });
            }}
            options={periods.map((p) => ({
              value: String(p.period),
              label: `${periodName(p.period)}, from ${day(p.start)}`,
            }))}
          />
        </div>
        <Heat
          label="Shift of every signal in every period"
          cells={cells}
          rowNames={periods.map((p) => `${periodName(p.period)}, ${day(p.start)}`)}
          steps={steps}
          describe={describe}
          column={column}
          row={period}
          onSelect={(c, p) => {
            const signal = rows[c]?.signal;
            if (signal) set({ signal, period: p + 1 });
          }}
        />
        <p className="mt-4 max-w-prose text-sm text-muted">
          {search.order === "family"
            ? "Signals that move together stand side by side, largest family first. A family is a statistical group, not a machine or a process step."
            : "Signals stand in file order. Neighbours are not known to be related."}{" "}
          A shift is not a fault, and no shift here is known to cause failures.
        </p>
      </Section>
      {row && (
        <Section title={row.signal}>
          <p className="mb-4 text-sm">
            <Link
              to="/signals"
              search={{ signal: row.signal, period: period + 1 }}
              hash="signal"
              className={LINK}
            >
              Open {row.signal}
            </Link>
          </p>
          <SimpleTable
            head={["Period", "Shift index", "What changed", "Not measured"]}
            rows={periods.map(({ period: p }) => [
              periodName(p),
              typeof row.shift_index[p] === "number" ? fixed(row.shift_index[p], 2) : "none",
              p === 0 ? "Nothing came before" : KIND_NAMES[kindAt(p)],
              percent(row.missing[p] ?? 0),
            ])}
            save={{
              title: `${row.signal} in every period`,
              summary: `${row.signal} shifted in ${count(row.shifted.filter(Boolean).length)} periods.`,
            }}
          />
        </Section>
      )}
    </>
  );
}
