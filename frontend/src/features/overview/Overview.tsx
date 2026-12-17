import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useMemo } from "react";

import type { Overview as OverviewData, PeriodRate } from "../../api/client";
import { overviewOptions, periodShiftsOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { rateOption, shiftOption } from "../../charts/options";
import { count, day, fixed, percent, periodName, span } from "../../lib/format";
import { SignalStrip } from "../../strip/SignalStrip";
import { SelectField } from "../../ui/filters";
import { Term } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { SIGNAL_NAMES } from "../search";
import {
  describeLink,
  describeShift,
  headline,
  linksLasted,
  shiftsExpected,
  shiftSteps,
} from "../words";

const route = getRouteApi("/overview");

export function Overview() {
  const overview = useQuery(overviewOptions());
  return (
    <>
      <PageHeader title="Overview">
        {overview.data
          ? headline(overview.data.periods)
          : "When did failures rise, and what changed?"}
      </PageHeader>
      <Result query={overview} what="the overview" height={900}>
        {(data) => <Loaded data={data} />}
      </Result>
    </>
  );
}

function Loaded({ data }: { data: OverviewData }) {
  const { periods, shifts, linked_signals: linked } = data;
  const search = route.useSearch();
  const navigate = route.useNavigate();
  // An address can name a period that this data does not have.
  const latest = periods.length - 1;
  const selected = Math.min((search.period ?? latest + 1) - 1, latest);
  const choose = (period: number) => {
    if (period < 0 || period > latest) return;
    void navigate({
      search: (old) => ({ ...old, period: period === latest ? undefined : period + 1 }),
      replace: true,
      resetScroll: false,
    });
  };

  const rates = useMemo(() => rateOption(periods, selected), [periods, selected]);
  const shifted = useMemo(() => shiftOption(shifts, selected), [shifts, selected]);
  const first = periods[0];
  const last = periods[latest];
  const period = periods[selected];
  if (!first || !last || !period) {
    return (
      <Empty title="No periods are loaded">
        Build the results and load them, as the runbook describes.
      </Empty>
    );
  }

  return (
    <>
      <Section title="Failures and shifts over time">
        <p className="mb-5 max-w-prose text-sm text-muted">
          {count(data.parts)} parts tested from {span(first.start, last.end)} {last.end.slice(0, 4)}
          , of which {count(data.failures)} failed. They are split into {periods.length} periods of
          almost equal size. Select a period to see what changed.
        </p>
        <div className="grid gap-x-10 gap-y-8 xl:grid-cols-[3fr_2fr]">
          <Chart
            title="Failure rate by period"
            summary={headline(periods)}
            height={280}
            option={rates}
            onPick={choose}
            table={
              <SimpleTable
                head={["Period", "Dates", "Parts", "Failed", "Rate", "95% interval"]}
                rows={periods.map((p) => [
                  periodName(p.period),
                  span(p.start, p.end),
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
            summary={shiftSummary(shifts.map((s) => s.shifted / s.compared))}
            height={280}
            option={shifted}
            // The first period has no bar, because nothing came before it.
            onPick={(index) => {
              choose(index + 1);
            }}
            table={
              <SimpleTable
                head={["Period", "Shifted", "Compared", "Share"]}
                rows={shifts.map((s) => [
                  periodName(s.period),
                  count(s.shifted),
                  count(s.compared),
                  percent(s.shifted / s.compared),
                ])}
              />
            }
          />
        </div>
      </Section>

      <Changes periods={periods} period={period} onPeriod={choose} />

      <Section title="Signals that differed in failed parts">
        <p className="mb-4 max-w-prose text-sm text-muted">
          {linked.length === 0
            ? "No signal differs between passed and failed parts beyond what chance would give."
            : `${count(linked.length)} of ${count(data.signals)} signals differed between passed and ` +
              "failed parts from the same period, over the whole three months. Each difference is small, and none is known to be a cause."}
        </p>
        {linked.length > 0 && <p className="mb-4 max-w-prose">{linksLasted(data.links_check)}</p>}
        {linked.length > 0 && (
          <SimpleTable
            head={["Signal", "Difference", "Adjusted p"]}
            rows={linked.map((s) => [
              <Link
                key="link"
                to="/signals"
                search={{ signal: s.signal, measure: "link" }}
                className={`font-mono ${LINK}`}
              >
                {s.signal}
              </Link>,
              describeLink(s),
              s.effect_q === null ? "" : fixed(s.effect_q, 3),
            ])}
          />
        )}
      </Section>
    </>
  );
}

function Changes({
  periods,
  period,
  onPeriod,
}: {
  periods: readonly PeriodRate[];
  period: PeriodRate;
  onPeriod: (period: number) => void;
}) {
  const index = period.period;
  const name = periodName(index);
  return (
    <Section title={`What changed in ${name.toLowerCase()}`}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <p className="max-w-prose text-sm">
          {span(period.start, period.end)}. {count(period.failures)} of {count(period.parts)} parts
          failed ({percent(period.rate)}).
        </p>
        <SelectField
          label="Period"
          value={String(index)}
          onChange={(value) => {
            onPeriod(Number(value));
          }}
          options={periods.map((p) => ({
            value: String(p.period),
            label: `${periodName(p.period)}, from ${day(p.start)}`,
          }))}
        />
      </div>
      {index === 0 ? (
        <Empty
          title="Nothing came before this period"
          action={{
            label: "Go to period 2",
            run: () => {
              onPeriod(1);
            },
          }}
        >
          Each period is compared with all the parts tested before it, so the first has no
          comparison.
        </Empty>
      ) : (
        <Shifts period={index} />
      )}
    </Section>
  );
}

function Shifts({ period }: { period: number }) {
  const query = useQuery(periodShiftsOptions({ path: { period } }));
  const search = route.useSearch();
  const navigate = route.useNavigate();
  return (
    <Result query={query} what="the shifts of this period" height={420}>
      {({ signals, threshold, expected }) => {
        const compared = signals.filter((s) => s.shift_index !== null);
        const shifted = compared.filter((s) => s.shifted);
        const largest = shifted
          .toSorted((a, b) => (b.shift_index ?? 0) - (a.shift_index ?? 0))
          .slice(0, 10);
        const remeasured = shifted.filter(
          (s) => Math.abs(s.missing - (s.missing_before ?? s.missing)) > 0.1,
        ).length;
        const selected = search.signal ?? largest[0]?.signal ?? signals[0]?.signal ?? "";
        return (
          <>
            <p className="mb-5 max-w-prose">
              <strong className="font-semibold">
                {count(shifted.length)} of {count(compared.length)} signals shifted
              </strong>{" "}
              away from everything measured before.
              {remeasured > 0 &&
                ` For ${count(remeasured)} of them, the share of parts with a value also changed by more than 10 points.`}
            </p>
            <SignalStrip
              label={`Shift of each signal in ${periodName(period).toLowerCase()}`}
              signals={signals.map((s) => ({ signal: s.signal, value: s.shift_index }))}
              steps={shiftSteps(threshold)}
              describe={describeShift(threshold)}
              gap="never measured before"
              selected={Math.max(0, SIGNAL_NAMES.indexOf(selected))}
              onSelect={(index) => {
                void navigate({
                  search: (old) => ({ ...old, signal: SIGNAL_NAMES[index] }),
                  replace: true,
                  resetScroll: false,
                });
              }}
              action={
                <Link
                  to="/signals"
                  search={{ signal: selected, period: period + 1 }}
                  className={LINK}
                >
                  Open {selected}
                </Link>
              }
            />
            <div className="mt-8 grid gap-x-10 gap-y-6 lg:grid-cols-[3fr_2fr]">
              <div>
                <h3 className="mb-2 font-medium">Largest shifts</h3>
                <SimpleTable
                  head={["Signal", "Shift index", "Not measured before", "Not measured now"]}
                  rows={largest.map((s) => [
                    <Link
                      key="link"
                      to="/signals"
                      search={{ signal: s.signal, period: period + 1 }}
                      className={`font-mono ${LINK}`}
                    >
                      {s.signal}
                    </Link>,
                    fixed(s.shift_index ?? 0, 2),
                    s.missing_before === null ? "" : percent(s.missing_before),
                    percent(s.missing),
                  ])}
                />
              </div>
              <div className="space-y-3 text-sm text-muted">
                <h3 className="font-medium text-ink">How to read this</h3>
                <p>
                  A signal has shifted when its{" "}
                  <Term meaning="The population stability index: how differently the values are spread now, compared with all earlier parts. Zero means no difference.">
                    shift index
                  </Term>{" "}
                  passes {threshold} and the change is unlikely to be chance.
                </p>
                <p>
                  Being measured more or less often than before counts as a shift too, even if the
                  values themselves stay the same.
                </p>
                {expected && <p>{shiftsExpected(shifted.length, expected)}</p>}
                <p>A shift is not a fault, and no shift here is known to cause failures.</p>
              </div>
            </div>
          </>
        );
      }}
    </Result>
  );
}

function shiftSummary(shares: readonly number[]) {
  return shares.length === 0
    ? "No period has an earlier one to compare with."
    : `Between ${percent(Math.min(...shares))} and ${percent(Math.max(...shares))} of signals shifted in every period after the first.`;
}
