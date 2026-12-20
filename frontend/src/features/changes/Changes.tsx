import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";

import type { Event, Events, FailureMonitor, Plan } from "../../api/client";
import {
  eventsOptions,
  failureMonitorOptions,
  onsetsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { barOption, linesOption } from "../../charts/lines";
import { asDate, count, day, percent, span } from "../../lib/format";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { describeEvent, eventsHeadline, rateChanges } from "../words";

const route = getRouteApi("/changes");
const BIN = 28;

export function Changes() {
  const events = useQuery(eventsOptions());
  return (
    <>
      <PageHeader title="Changes">
        {events.data ? eventsHeadline(events.data.events) : "When did the process change?"}
      </PageHeader>
      <Result query={events} what="the changes" height={[990, 1100]}>
        {(data) => <EventSection data={data} />}
      </Result>
      <RateSection />
      <PlanSection />
    </>
  );
}

function EventSection({ data }: { data: Events }) {
  const navigate = useNavigate();
  const { dates, events, states, reach } = data;
  const bins = useMemo(() => {
    const last = Math.max(0, ...dates.map((d) => d.part));
    return Array.from({ length: Math.ceil((last + 1) / BIN) }, (_, index) => {
      const from = index * BIN + 1;
      const inside = dates.filter((d) => d.part >= from && d.part < from + BIN);
      return {
        from,
        signals: inside.reduce((sum, d) => sum + d.signals, 0),
        event: events.find((e) => e.part_first < from + BIN && e.part_last >= from),
      };
    });
  }, [dates, events]);
  const option = useMemo(
    () =>
      barOption(
        bins.map((b) => ({
          name: `Part ${b.from}`,
          value: b.signals,
          strong: b.event !== undefined,
        })),
        (value) => `${count(value)} signals changed`,
      ),
    [bins],
  );
  return (
    <>
      <Section title="Dates that stand out">
        <p className="mb-5 max-w-prose text-sm text-muted">
          A signal is dated only where its values before and after differ more than any reordering
          of the process would give. Many signals change on their own. An event is a date around
          which more families of signals changed than chance would gather within {count(2 * reach)}{" "}
          parts.
        </p>
        {events.length === 0 ? (
          <Empty title="No date stands out">
            Signals changed, but not together more often than chance would have it.
          </Empty>
        ) : (
          <ul className="mb-8 space-y-4">
            {events.map((event) => (
              <li key={event.event} className="border-l-2 border-shift-3 pl-4">
                <Link
                  to="/changes/$event"
                  params={{ event: event.event }}
                  className={`font-medium ${LINK}`}
                >
                  Around {day(event.date)}
                </Link>
                <p className="mt-1 max-w-prose text-sm">{describeEvent(event)}</p>
              </li>
            ))}
          </ul>
        )}
        <Chart
          title="Signals that changed, by part made"
          summary={`${count(data.changes)} dated changes. ${eventsHeadline(events)}`}
          height={240}
          option={option}
          onPick={(index) => {
            const event = bins[index]?.event;
            if (event) void navigate({ to: "/changes/$event", params: { event: event.event } });
          }}
          table={
            <SimpleTable
              head={["From part", "Signals changed", "Event"]}
              rows={bins.map((b) => [
                count(b.from),
                count(b.signals),
                b.event ? `Around ${day(b.event.date)}` : "",
              ])}
            />
          }
        />
        <p className="mt-3 max-w-prose text-sm text-muted">
          Coloured bars belong to an event. Changing together may mean a shared cause, or only a
          shared calendar. The data cannot say which.
        </p>
      </Section>
      <Section title="Operating states">
        <StatesView states={states} events={events} />
      </Section>
    </>
  );
}

function StatesView({ states, events }: { states: Events["states"]; events: readonly Event[] }) {
  const { runs } = states;
  const first = runs[0];
  const last = runs.at(-1);
  const tried = (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-muted">How many states were tried?</summary>
      <div className="mt-2 max-w-md">
        <SimpleTable
          head={["States", "Found again"]}
          rows={states.agreement.map((a) => [count(a.states), a.agreement.toFixed(2)])}
        />
        <p className="mt-2 text-muted">
          Half of the signal families choose the states, and the other half choose them again. 1
          means the same states, 0 means no more agreement than chance. At least 0.80 is needed.
        </p>
      </div>
    </details>
  );
  if (!first || !last || states.states === 0)
    return (
      <>
        <Empty title="No lasting states were found">
          Grouping alike stretches of production gave a different answer from each half of the
          signals, so none is shown.
        </Empty>
        {tried}
      </>
    );
  const total = last.end_part - first.start_part + 1;
  const stretches = runs.reduce<
    { state: number; start: number; end: number; from: string; to: string }[]
  >((all, run) => {
    const open = all.at(-1);
    if (open?.state === run.state)
      return [...all.slice(0, -1), { ...open, end: run.end_part, to: run.end }];
    return [
      ...all,
      { state: run.state, start: run.start_part, end: run.end_part, from: run.start, to: run.end },
    ];
  }, []);
  const near = events.find((e) =>
    stretches.slice(1).some((s) => Math.abs(s.start - e.part) <= states.run),
  );
  return (
    <>
      <p className="mb-4 max-w-prose">
        Alike stretches of production fall into {count(states.states)} states, and both halves of
        the signals agree on them.
        {near && ` One boundary lies at the event around ${day(near.date)}.`}
      </p>
      <ol className="flex h-12 w-full overflow-hidden rounded-xs border border-line">
        {stretches.map((s) => (
          <li
            key={s.start}
            style={{ width: `${((s.end - s.start + 1) / total) * 100}%` }}
            className={`flex items-center justify-center border-r border-line text-sm font-medium last:border-0 ${s.state % 2 ? "bg-accent-soft" : "bg-surface"}`}
            title={`State ${STATE_NAMES[s.state]}, ${span(s.from, s.to)}`}
          >
            {STATE_NAMES[s.state]}
            <span className="sr-only">
              , from {day(s.from)} to {day(s.to)}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 flex justify-between text-xs text-muted" aria-hidden="true">
        <span>{day(first.start)}</span>
        <span>{day(last.end)}</span>
      </p>
      <p className="mt-3 max-w-prose text-sm text-muted">
        A state is a pattern in the signals. Nobody can say here what it stands for, and a steady
        drift can also look like two states.
      </p>
      {tried}
    </>
  );
}

const STATE_NAMES = ["A", "B", "C", "D", "E", "F"];

function RateSection() {
  const query = useQuery(failureMonitorOptions());
  return (
    <Section title="When did the failure rate change?">
      <Result query={query} what="the failure rate" height={[630, 900]}>
        {(monitor) => <Rate monitor={monitor} />}
      </Result>
    </Section>
  );
}

function Rate({ monitor }: { monitor: FailureMonitor }) {
  const { rates, changes, alarms } = monitor;
  const option = useMemo(() => {
    const at = (date: string) => asDate(date).getTime();
    return linesOption(
      [
        { name: "Failure rate", points: rates.map((r) => [at(r.date), r.rate]) },
        { name: "Low end", look: "muted", width: 1, points: rates.map((r) => [at(r.date), r.low]) },
        {
          name: "High end",
          look: "muted",
          width: 1,
          points: rates.map((r) => [at(r.date), r.high]),
        },
      ],
      {
        x: (v) => day(new Date(v).toISOString()),
        y: (v) => `${Math.round(v * 100)}%`,
        time: true,
        zero: true,
        bands: changes.map((c) => ({ from: at(c.date_low), to: at(c.date_high) })),
        marks: [
          ...changes.map((c) => ({ x: at(c.date), name: "Changed" })),
          ...alarms.map((a) => ({ x: at(a.date), name: a.direction === "up" ? "▲" : "▼" })),
        ],
      },
    );
  }, [rates, changes, alarms]);
  return (
    <>
      <p className="mb-4 max-w-prose">{rateChanges(monitor)}</p>
      <Chart
        title={`Failure rate of the latest ${count(monitor.window)} parts`}
        summary={rateChanges(monitor)}
        height={280}
        option={option}
        table={
          <SimpleTable
            head={["Date", "Up to part", "Rate", "95% interval"]}
            rows={rates
              .filter((_, i) => i % 8 === 0)
              .map((r) => [
                day(r.date),
                count(r.part),
                percent(r.rate),
                `${percent(r.low)} to ${percent(r.high)}`,
              ])}
          />
        }
      />
      <div className="mt-6 grid *:min-w-0 gap-x-10 gap-y-6 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 font-medium">What a live chart would have said</h3>
          {alarms.length === 0 ? (
            <p className="text-sm text-muted">No alarm would have rung.</p>
          ) : (
            <SimpleTable
              head={["Date", "Part", "Alarm", "Usual rate then"]}
              rows={alarms.map((a) => [
                day(a.date),
                <Link
                  key="part"
                  to="/parts/$partId"
                  params={{ partId: a.part }}
                  className={`font-mono ${LINK}`}
                >
                  {a.part}
                </Link>,
                a.direction === "up" ? "Rate rose" : "Rate fell",
                percent(a.usual),
              ])}
              save={{ title: "Failure rate alarms", summary: "Looking only backwards." }}
            />
          )}
        </div>
        <div className="space-y-3 text-sm text-muted">
          <h3 className="font-medium text-ink">How to read this</h3>
          <p>
            The shaded band and its line are found with hindsight, from the whole record. Triangles
            are alarms that look only backwards, so they come later, and some are false.
          </p>
          <p>
            An alarm looks for a rate that doubled or halved. It is set to ring falsely about once
            in {count(monitor.quiet)} parts. Its usual rate comes from{" "}
            {count(monitor.reference_parts)} parts, learned again after each alarm, and is itself
            uncertain.
          </p>
          <p>
            The failure rate and the signals may change around the same date without one explaining
            the other.
          </p>
        </div>
      </div>
    </>
  );
}

function PlanSection() {
  const search = route.useSearch();
  const query = useQuery(onsetsOptions());
  return (
    <Section title="What was measured, and when that changed">
      <Result query={query} what="the measuring plans" height={[600, 640]}>
        {({ plans }) => {
          const changed = plans.filter((p) => p.changes.length > 0);
          const shown = search.plans === "all" ? plans : changed;
          return (
            <>
              <p className="mb-4 max-w-prose text-sm text-muted">
                Signals go missing in groups: {count(plans.length)} groups share exactly the same
                missing parts, and {count(changed.length)} of them changed how often they are
                measured. This describes the measuring, not the process. Why it changed is unknown.
              </p>
              <SimpleTable
                head={["Signals", "How many", "Not measured", "Changes"]}
                rows={shown.map((plan) => [
                  <PlanSignals key="signals" plan={plan} />,
                  count(plan.signals.length),
                  percent(plan.missing),
                  plan.changes.length === 0 ? (
                    "None"
                  ) : (
                    <ul key="changes">
                      {plan.changes.map((c) => (
                        <li key={c.part}>
                          {day(c.date)}: {percent(c.before)} to {percent(c.after)} missing
                        </li>
                      ))}
                    </ul>
                  ),
                ])}
                save={{
                  title: "Measuring plans",
                  summary: `${count(changed.length)} of ${count(plans.length)} groups changed.`,
                }}
              />
              <p className="mt-3 text-sm">
                <Link
                  from="/changes"
                  to="/changes"
                  search={{ plans: search.plans === "all" ? undefined : "all" }}
                  resetScroll={false}
                  replace
                  className={LINK}
                >
                  {search.plans === "all"
                    ? "Show only the groups that changed"
                    : "Show every group"}
                </Link>
              </p>
            </>
          );
        }}
      </Result>
    </Section>
  );
}

function PlanSignals({ plan }: { plan: Plan }) {
  const [first] = plan.signals;
  if (!first) return null;
  return (
    <>
      <Link to="/signals" search={{ signal: first }} hash="signal" className={`font-mono ${LINK}`}>
        {first}
      </Link>
      {plan.signals.length > 1 && (
        <details className="inline-block pl-2 align-top text-muted">
          <summary className="cursor-pointer">and {count(plan.signals.length - 1)} more</summary>
          <p className="max-w-72 font-mono text-xs whitespace-normal">
            {plan.signals.slice(1).join(" ")}
          </p>
        </details>
      )}
    </>
  );
}
