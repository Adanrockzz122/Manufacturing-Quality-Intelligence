import { useQueries, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";

import type { LinksCheck, PeriodRate, PeriodShifts, Signal } from "../../api/client";
import {
  driftOptions,
  periodShiftsOptions,
  signalsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { day, periodName } from "../../lib/format";
import { SignalStrip } from "../../strip/SignalStrip";
import { ChoiceField, SelectField } from "../../ui/filters";
import { PageHeader, Section } from "../../ui/page";
import { problemIn } from "../../ui/Result";
import { Failed, Loading } from "../../ui/states";
import { SIGNAL_NAMES, type SignalsSearch } from "../search";
import { describeLink, describeShift, LINK_STEPS, linksLasted, shiftSteps } from "../words";
import { SignalDetail } from "./SignalDetail";
import { SignalTable, type SignalRow } from "./SignalTable";

const route = getRouteApi("/signals");

export function Signals() {
  const search = route.useSearch();
  const [signals, drift] = useQueries({
    queries: [signalsOptions({ query: { limit: SIGNAL_NAMES.length } }), driftOptions()],
  });
  const latest = (drift.data?.periods.length ?? 1) - 1;
  const period = Math.min((search.period ?? latest + 1) - 1, latest);
  const shifts = useQuery({
    ...periodShiftsOptions({ path: { period } }),
    enabled: drift.isSuccess,
    // Keeps the page still while another period loads.
    placeholderData: (previous) => previous,
  });

  const failed = [signals, drift, shifts].find((query) => query.isError);
  return (
    <>
      <PageHeader title="Signals">
        Which signals shifted, and which differed in failed parts? Names are column positions: what
        each one measured was not published.
      </PageHeader>
      {failed ? (
        <Failed
          title="Could not load the signals"
          action={{ label: "Try again", run: () => void failed.refetch() }}
        >
          {problemIn(failed.error)}
        </Failed>
      ) : signals.isSuccess && drift.isSuccess && shifts.isSuccess ? (
        <Loaded
          signals={signals.data.items}
          lasted={signals.data.links_check}
          periods={drift.data.periods}
          shifts={shifts.data}
        />
      ) : (
        <Loading label="Loading signals" height={900} />
      )}
    </>
  );
}

function Loaded({
  signals,
  lasted,
  periods,
  shifts,
}: {
  signals: readonly Signal[];
  lasted: LinksCheck;
  periods: readonly PeriodRate[];
  shifts: PeriodShifts;
}) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<SignalsSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const { threshold, period } = shifts;

  const rows = useMemo<SignalRow[]>(() => {
    const moved = new Map(shifts.signals.map((s) => [s.signal, s]));
    return signals.map((signal) => {
      const shift = moved.get(signal.signal);
      return { ...signal, shift: shift?.shift_index ?? null, shifted: shift?.shifted ?? false };
    });
  }, [signals, shifts]);

  const selected = Math.max(
    0,
    rows.findIndex((row) => row.signal === search.signal),
  );
  const select = (index: number) => {
    const row = rows[index];
    if (row) set({ signal: row.signal });
  };

  return (
    <>
      <Section title="All signals">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <ChoiceField
            label="Colour by"
            value={search.measure}
            onChange={(measure) => {
              set({ measure });
            }}
            options={[
              { value: "shift", label: "Shift" },
              { value: "link", label: "Difference in failed parts" },
            ]}
          />
          <SelectField
            label="Shift in"
            value={String(period)}
            onChange={(value) => {
              const next = Number(value);
              set({ period: next === periods.length - 1 ? undefined : next + 1 });
            }}
            options={periods.map((p) => ({
              value: String(p.period),
              label: `${periodName(p.period)}, from ${day(p.start)}`,
            }))}
          />
        </div>
        {search.measure === "shift" ? (
          <SignalStrip
            label={`Shift of each signal in ${periodName(period).toLowerCase()}`}
            signals={rows.map((row) => ({ signal: row.signal, value: row.shift }))}
            steps={shiftSteps(threshold)}
            describe={describeShift(threshold)}
            gap={period === 0 ? "nothing came before this period" : "never measured before"}
            selected={selected}
            onSelect={select}
          />
        ) : (
          <SignalStrip
            label="Difference between failed and passed parts for each signal"
            signals={rows.map((row) => ({
              signal: row.signal,
              value: row.effect === null ? null : row.effect - 0.5,
              unclear: !row.linked,
            }))}
            steps={LINK_STEPS}
            describe={(_, index) => {
              const row = rows[index];
              return row ? describeLink(row) : "";
            }}
            gap="never changes"
            legend={[
              { level: 0, text: "No clear difference, however tall" },
              {
                level: 3,
                text: `Differed in failed parts (${rows.filter((row) => row.linked).length})`,
              },
            ]}
            selected={selected}
            onSelect={select}
          />
        )}
        {search.measure === "link" && (
          <p className="mt-4 max-w-prose text-sm">{linksLasted(lasted)}</p>
        )}
      </Section>

      <div id="signal" className="scroll-mt-14 lg:scroll-mt-2">
        <Section title={search.signal}>
          <SignalDetail
            signal={search.signal}
            periods={periods}
            threshold={threshold}
            // Not repeated when the strip above already says it.
            lasted={search.measure === "link" ? undefined : lasted}
          />
        </Section>
      </div>

      <SignalTable rows={rows} lasted={lasted} period={period} search={search} set={set} />
    </>
  );
}
