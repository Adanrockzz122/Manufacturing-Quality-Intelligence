import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";

import type { AlarmBudget, ControlChart } from "../../api/client";
import {
  alarmBudgetOptions,
  controlChartOptions,
  driftOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { linesOption } from "../../charts/lines";
import { count, day, fixed, reading } from "../../lib/format";
import { ChoiceField, RangeField } from "../../ui/filters";
import { Term } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { SpanField } from "../../ui/SpanField";
import { Result } from "../../ui/Result";
import { SignalField } from "../../ui/SignalField";
import { SimpleTable } from "../../ui/SimpleTable";
import type { ChartSearch } from "./search";

const route = getRouteApi("/charts");

const KINDS = {
  individuals: "Individuals",
  ewma: "EWMA",
  cusum: "CUSUM",
} as const;
const MEANING = {
  individuals:
    "Every reading by itself. Quick to see one extreme part, slow to see a small lasting change.",
  ewma: "A running average that forgets slowly. Good at small lasting changes.",
  cusum:
    "Adds up how far readings fall from the centre. Also good at small lasting changes, and shows when one began: where the line last left zero.",
};

export function ControlCharts() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<ChartSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const periods = useQuery(driftOptions()).data?.periods;
  const parts = periods?.reduce((sum, p) => sum + p.parts, 0) ?? 1567;
  const chart = useQuery({
    ...controlChartOptions({
      path: { signal: search.signal },
      query: {
        kind: search.kind,
        limits: search.limits,
        first: search.from,
        last: Math.min(search.to, parts),
      },
    }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Control charts">
        Learn what is normal from a stretch you trust, then see when a signal left it.
      </PageHeader>
      <Section title="Chart">
        <div className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-4">
          <SignalField
            value={search.signal}
            onChange={(signal) => {
              set({ signal });
            }}
          />
          <ChoiceField
            label="Chart"
            value={search.kind}
            onChange={(kind) => {
              set({ kind });
            }}
            options={[
              { value: "individuals", label: KINDS.individuals },
              { value: "ewma", label: KINDS.ewma },
              { value: "cusum", label: KINDS.cusum },
            ]}
          />
          <ChoiceField
            label="Limits"
            value={search.limits}
            onChange={(limits) => {
              set({ limits });
            }}
            options={[
              { value: "resampled", label: "Fitted to this data" },
              { value: "textbook", label: "Textbook" },
            ]}
          />
          <SpanField
            label="Learn from parts"
            value={[search.from, Math.min(search.to, parts)]}
            onChange={([from, to]) => {
              set({ from, to });
            }}
            min={1}
            max={parts}
            least={40}
          />
        </div>
        <p className="mb-6 max-w-prose text-sm text-muted">{MEANING[search.kind]}</p>
        <Result query={chart} what="the chart" height={[645, 915]}>
          {(data) => <Loaded chart={data} />}
        </Result>
      </Section>
      <Budget search={search} set={set} />
    </>
  );
}

function Loaded({ chart }: { chart: ControlChart }) {
  const navigate = useNavigate();
  const { points, alarms, kind, rules } = chart;
  const byPart = useMemo(() => new Map(points.map((p) => [p.part_id, p])), [points]);
  const option = useMemo(() => {
    const at = (key: "point" | "lower" | "upper") => points.map((p) => [p.part_id, p[key]]);
    return linesOption(
      [
        {
          name: KINDS[kind],
          points: at("point"),
          look: kind === "individuals" ? "grey" : "ink",
          dots: kind === "individuals",
          width: 1.5,
        },
        { name: "Upper limit", points: at("upper"), look: "muted", dashed: true, width: 1 },
        ...(kind === "cusum"
          ? []
          : [
              {
                name: "Lower limit",
                points: at("lower"),
                look: "muted" as const,
                dashed: true,
                width: 1,
              },
            ]),
        {
          name: "Alarm",
          look: "shift",
          dots: true,
          diamonds: true,
          points: alarms.flatMap((a) => {
            const point = byPart.get(a.part_id);
            return point ? [[a.part_id, point.point]] : [];
          }),
        },
      ],
      {
        x: (v) => `Part ${Math.round(v)}`,
        y: reading,
        bands: [{ from: chart.reference_from, to: chart.reference_to, name: "Learned from" }],
        marks: kind === "cusum" ? [] : [{ y: chart.centre, name: "Centre" }],
      },
    );
  }, [points, alarms, kind, byPart, chart]);
  const later = alarms.filter((a) => a.part_id > chart.reference_to);
  const watched = points.filter((p) => p.part_id > chart.reference_to).length;
  const summary =
    later.length === 0
      ? `No alarm among the ${count(watched)} parts after the stretch it learned from.`
      : `${count(later.length)} alarms among the ${count(watched)} parts after the stretch it learned from.`;
  return (
    <>
      <p className="mb-4 max-w-prose">{summary}</p>
      <Chart
        title={`${chart.signal}, ${KINDS[kind]}`}
        summary={summary}
        height={340}
        option={option}
        dense
        onMark={([part]) => {
          if (part !== undefined)
            void navigate({ to: "/parts/$partId", params: { partId: part }, hash: chart.signal });
        }}
        table={
          <SimpleTable
            head={["Part", "Date", "Reading", "Charted", "Alarm"]}
            rows={alarms.slice(0, 200).map((a) => {
              const p = byPart.get(a.part_id);
              return [
                a.part_id,
                p ? day(p.tested_at) : "",
                p ? reading(p.value) : "",
                p ? reading(p.point) : "",
                rules[a.rule] ?? a.rule,
              ];
            })}
          />
        }
      />
      <div className="mt-6 grid *:min-w-0 gap-x-10 gap-y-6 lg:grid-cols-2">
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-muted">Learned from</dt>
            <dd>
              {count(chart.reference_parts)} parts: centre {reading(chart.centre)}, spread{" "}
              {reading(chart.spread)}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Limit</dt>
            <dd>
              {fixed(chart.limit, 2)} {kind === "cusum" ? "spreads added up" : "spreads"},{" "}
              {chart.limits === "textbook"
                ? "which assumes independent readings with a bell shape"
                : `set so that an unchanging process rings about once in ${count(chart.quiet)} parts`}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Likeness between neighbouring parts</dt>
            <dd>
              {fixed(chart.likeness, 2)}.{" "}
              {chart.likeness > 0.2
                ? "High enough that textbook limits would ring too often."
                : "Low, so textbook limits are roughly right if the readings have a bell shape."}
            </dd>
          </div>
        </dl>
        <div className="space-y-3 text-sm text-muted">
          <h3 className="font-medium text-ink">How to read this</h3>
          {kind === "individuals" && (
            <ul className="list-disc space-y-1 pl-5">
              {Object.values(rules).map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          )}
          <p>
            An alarm says the signal left what it was like in the stretch above. It is only as good
            as that stretch, and this record may hold none that was truly steady.
          </p>
          <p>
            An alarm is not a fault.{" "}
            <Link to="/signals" search={{ signal: chart.signal }} hash="signal" className={LINK}>
              See everything about {chart.signal}
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}

const DAILY = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20] as const;

function Budget({
  search,
  set,
}: {
  search: ChartSearch;
  set: (change: Partial<ChartSearch>) => void;
}) {
  const query = useQuery({
    ...alarmBudgetOptions({ query: { per_day: search.perDay } }),
    placeholderData: keepPreviousData,
  });
  const at = Math.max(
    0,
    DAILY.findIndex((n) => n === search.perDay),
  );
  return (
    <Section title="How many false alarms can you live with?">
      <p className="mb-5 max-w-prose text-sm text-muted">
        One chart rarely rings falsely. Hundreds of them do, every day, and then nobody listens.
        Choose a number, and see how strict the limits must be and how much later real changes are
        noticed.
      </p>
      <RangeField
        label="False alarms a day, over all signals"
        min={0}
        max={DAILY.length - 1}
        step={1}
        value={at}
        onChange={(next) => {
          set({ perDay: DAILY[next] ?? 1 });
        }}
        format={(next) => String(DAILY[next] ?? 1)}
      />
      <div className="mt-5">
        <Result query={query} what="the budget" height={[170, 415]}>
          {(budget) => <BudgetTable budget={budget} />}
        </Result>
      </div>
    </Section>
  );
}

function BudgetTable({ budget }: { budget: AlarmBudget }) {
  const shifts = budget.charts[0]?.delays.map((d) => d.shift) ?? [];
  return (
    <div className="grid gap-x-10 gap-y-6 *:min-w-0 lg:grid-cols-[3fr_2fr]">
      <SimpleTable
        head={["Chart", "Limit", ...shifts.map((s) => `Change of ${s}`)]}
        rows={budget.charts.map((c) => [
          KINDS[c.kind],
          fixed(c.limit, 2),
          ...c.delays.map((d) => `${count(Math.round(d.parts))} parts`),
        ])}
        save={{
          title: "Alarm budget",
          summary: `Average parts until an alarm, at ${budget.per_day} false alarms a day.`,
        }}
      />
      <div className="space-y-3 text-sm">
        <p>
          With {count(budget.families)} families of signals and{" "}
          {count(Math.round(budget.parts_per_day))} parts a day, each chart may ring falsely once in{" "}
          <strong className="font-semibold">{count(Math.round(budget.quiet))} parts</strong>.
        </p>
        <p>
          On this record, the usual limit of three spreads rings{" "}
          <strong className="font-semibold">
            {fixed(budget.three_spreads, 1)} times for each part
          </strong>
          , and this budget&apos;s limit {fixed(budget.budgeted, 1)} times, when it learns from the
          first {count(budget.reference_parts)} parts.
        </p>
        <p className="text-muted">
          The table assumes independent readings with a{" "}
          <Term meaning="A normal distribution: most readings near the middle, and extreme ones very rare.">
            bell shape
          </Term>
          . Changes are in spreads. The real count is higher, because this process keeps changing
          and has extreme readings. A limit alone cannot repair that.
        </p>
      </div>
    </div>
  );
}
