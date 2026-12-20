import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useMemo } from "react";

import type { Overview as OverviewData, PeriodRate, SignalShift } from "../../api/client";
import {
  eventsOptions,
  overviewOptions,
  periodShiftsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { linesOption } from "../../charts/lines";
import { rateOption, shiftOption, weekOption } from "../../charts/options";
import { count, day, fixed, percent, periodName, span } from "../../lib/format";
import { SignalStrip } from "../../strip/SignalStrip";
import { ChoiceField, SelectField } from "../../ui/filters";
import { Term } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { SIGNAL_NAMES } from "../search";
import {
  describeEvent,
  describeLink,
  describeShift,
  eventsHeadline,
  headline,
  KIND_NAMES,
  linksLasted,
  shiftKind,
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
      <Result query={overview} what="the overview" height={[2620, 3630]}>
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

  const weekly = search.by === "weeks";
  const rates = useMemo(
    () => (weekly ? weekOption(data.weeks) : rateOption(periods, selected)),
    [weekly, data.weeks, periods, selected],
  );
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
        <div className="grid *:min-w-0 gap-x-10 gap-y-8 xl:grid-cols-[3fr_2fr]">
          <div>
            <Chart
              key={weekly ? "weeks" : "periods"}
              title={weekly ? "Failure rate by week" : "Failure rate by period"}
              summary={weekly ? "Weeks with few parts have wide intervals." : headline(periods)}
              height={280}
              option={rates}
              onPick={weekly ? undefined : choose}
              table={
                weekly ? (
                  <SimpleTable
                    head={["Week from", "Parts", "Failed", "Rate", "95% interval"]}
                    rows={data.weeks.map((w) => [
                      day(w.week),
                      count(w.parts),
                      count(w.failures),
                      percent(w.rate),
                      `${percent(w.low)} to ${percent(w.high)}`,
                    ])}
                  />
                ) : (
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
                )
              }
            />
            <div className="mt-3 print:hidden">
              <ChoiceField
                label="Rate by"
                value={search.by ?? "periods"}
                onChange={(by) =>
                  void navigate({
                    search: (old) => ({ ...old, by: by === "weeks" ? "weeks" : undefined }),
                    replace: true,
                    resetScroll: false,
                  })
                }
                options={[
                  { value: "periods", label: "Periods" },
                  { value: "weeks", label: "Weeks" },
                ]}
              />
            </div>
          </div>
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

      <Dates />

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

/** Events say in a line what the counts below say in hundreds of signals. */
function Dates() {
  const query = useQuery(eventsOptions());
  return (
    <Section title="Dates that stand out">
      <Result query={query} what="the dates that stand out" height={[140, 200]}>
        {({ events }) => (
          <>
            <p className="mb-3 max-w-prose">{eventsHeadline(events)}</p>
            <ul className="mb-3 space-y-2">
              {events.map((event) => (
                <li key={event.event} className="max-w-prose text-sm">
                  <Link to="/changes/$event" params={{ event: event.event }} className={LINK}>
                    Around {day(event.date)}
                  </Link>
                  : {describeEvent(event).toLowerCase()}
                </li>
              ))}
            </ul>
            <Link to="/changes" className={`text-sm ${LINK}`}>
              See every dated change
            </Link>
          </>
        )}
      </Result>
    </Section>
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
          failed ({percent(period.rate)}).{" "}
          <Link to="/report/$period" params={{ period: index + 1 }} className={LINK}>
            One-page report
          </Link>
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
    <Result query={query} what="the shifts of this period" height={[910, 1400]}>
      {({ signals, threshold, expected }) => {
        const compared = signals.filter((s) => s.shift_index !== null);
        const shifted = compared.filter((s) => s.shifted);
        const largest = shifted
          .toSorted((a, b) => (b.shift_index ?? 0) - (a.shift_index ?? 0))
          .slice(0, 10);
        const remeasured = shifted.filter(
          (s) => Math.abs(s.missing - (s.missing_before ?? s.missing)) > 0.1,
        ).length;
        const kind = search.kind ?? "all";
        const drawn = signals.map((s) => ({
          signal: s.signal,
          value:
            s.shift_index !== null &&
            s.shifted &&
            ((kind === "readings" && !s.readings_shifted) ||
              (kind === "measuring" && !s.measuring_changed))
              ? 0
              : s.shift_index,
        }));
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
            <div className="mb-5">
              <ChoiceField
                label="Show"
                value={kind}
                onChange={(next) =>
                  void navigate({
                    search: (old) => ({ ...old, kind: next === "all" ? undefined : next }),
                    replace: true,
                    resetScroll: false,
                  })
                }
                options={[
                  { value: "all", label: "All shifts" },
                  { value: "readings", label: "Readings" },
                  { value: "measuring", label: "Measuring" },
                ]}
              />
              <p className="mt-2 max-w-prose text-sm text-muted">
                {kind === "measuring"
                  ? "Only shifted signals whose share of measured parts changed by more than 10 points. The others are drawn flat."
                  : kind === "readings"
                    ? "Only signals whose values shifted by themselves. The others are drawn flat."
                    : `The values of ${count(shifted.filter((s) => s.readings_shifted).length)} shifted signals moved. For the rest, the change is in how often they were measured, or too weak to tell.`}
              </p>
            </div>
            <SignalStrip
              label={`Shift of each signal in ${periodName(period).toLowerCase()}`}
              signals={drawn}
              steps={shiftSteps(threshold)}
              describe={(_, index) => describeShift(threshold)(signals[index]?.shift_index ?? 0)}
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
            <div className="mt-8 grid *:min-w-0 gap-x-10 gap-y-6 lg:grid-cols-[3fr_2fr]">
              <div>
                <h3 className="mb-2 font-medium">Largest shifts</h3>
                <SimpleTable
                  head={["Signal", "Shift index", "Change in", "Not measured before", "Now"]}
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
                    KIND_NAMES[shiftKind(s)],
                    s.missing_before === null ? "" : percent(s.missing_before),
                    percent(s.missing),
                  ])}
                  save={{
                    title: `Largest shifts in ${periodName(period).toLowerCase()}`,
                    summary: `${count(shifted.length)} of ${count(compared.length)} signals shifted.`,
                  }}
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
            <details className="mt-8">
              <summary className="cursor-pointer font-medium">
                How much does the limit of {threshold} matter?
              </summary>
              <div className="mt-4">
                <Limits signals={compared} threshold={threshold} />
              </div>
            </details>
          </>
        );
      }}
    </Result>
  );
}

const LIMITS = Array.from({ length: 39 }, (_, index) => 0.05 + index * 0.025);

/** How the count would change with another limit. It shows a curve and offers no choice, so that
 * nobody can pick the limit that suits them. */
function Limits({ signals, threshold }: { signals: readonly SignalShift[]; threshold: number }) {
  const above = (limit: number) => signals.filter((s) => (s.shift_index ?? 0) > limit).length;
  const points = LIMITS.map((limit) => [limit, above(limit)] as const);
  return (
    <Chart
      title="Signals above each limit"
      summary={`${count(above(0.1))} signals are above 0.1, ${count(above(threshold))} above ${threshold} and ${count(above(0.5))} above 0.5.`}
      height={200}
      option={linesOption([{ name: "Signals above the limit", points }], {
        x: (v) => fixed(v, 2),
        y: (v) => count(Math.round(v)),
        marks: [{ x: threshold, name: "Limit in use" }],
        zero: true,
      })}
      table={
        <SimpleTable
          head={["Limit", "Signals above it"]}
          rows={points.filter((_, i) => i % 2 === 0).map(([x, y]) => [fixed(x, 2), count(y)])}
        />
      }
    />
  );
}

function shiftSummary(shares: readonly number[]) {
  return shares.length === 0
    ? "No period has an earlier one to compare with."
    : `Between ${percent(Math.min(...shares))} and ${percent(Math.max(...shares))} of signals shifted in every period after the first.`;
}
