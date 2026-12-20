import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";

import type { WholeProcess } from "../../api/client";
import { wholeProcessOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { linesOption } from "../../charts/lines";
import { count, day, fixed, percent } from "../../lib/format";
import { ChoiceField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";

const route = getRouteApi("/whole");

export function Whole() {
  const query = useQuery(wholeProcessOptions());
  return (
    <>
      <PageHeader title="Whole process">
        One chart for every signal at once. A part can read normally on each signal and still be an
        unusual combination.
      </PageHeader>
      <Result query={query} what="the whole process" height={[1790, 2860]}>
        {(data) => <Loaded data={data} />}
      </Result>
    </>
  );
}

function Loaded({ data }: { data: WholeProcess }) {
  const { against } = route.useSearch();
  const navigate = route.useNavigate();
  const go = useNavigate();
  const { points, reference, rate, false_alarms: alarms, furthest } = data;
  const moving = against !== "first";
  const option = useMemo(() => {
    const at = (p: (typeof points)[number]) => (moving ? p.moving : p.fixed);
    const seen = points.flatMap((p) => {
      const value = at(p);
      return value === null ? [] : [[p.part, value] as const];
    });
    const first = points[0]?.part ?? 1;
    return linesOption(
      [
        {
          name: "Within the limit",
          look: "grey",
          dots: true,
          points: seen.filter(([, v]) => v <= 1),
        },
        {
          name: "Beyond the limit",
          look: "shift",
          dots: true,
          diamonds: true,
          points: seen.filter(([, v]) => v > 1),
        },
      ],
      {
        x: (v) => `Part ${Math.round(v)}`,
        y: (v) => fixed(v, 1),
        zero: true,
        marks: [{ y: 1, name: "Limit" }],
        bands: moving ? [] : [{ from: first, to: first + reference - 1, name: "Learned from" }],
      },
    );
  }, [points, moving, reference]);
  const judged = points
    .slice(reference)
    .map((p) => (moving ? p.moving : p.fixed))
    .filter((v) => v !== null);
  const beyond = judged.filter((v) => v > 1).length;
  const summary = `${count(beyond)} of ${count(judged.length)} later parts (${percent(beyond / Math.max(1, judged.length))}) are beyond the limit, where ${percent(rate)} would be if nothing changed.`;
  return (
    <>
      <Section title="Distance from usual, all signals together">
        <div className="mb-5">
          <ChoiceField
            label="Compared with"
            value={moving ? "before" : "first"}
            onChange={(next) =>
              void navigate({
                search: { against: next === "first" ? "first" : undefined },
                replace: true,
                resetScroll: false,
              })
            }
            options={[
              { value: "before", label: `The ${count(reference)} parts just before` },
              { value: "first", label: `The first ${count(reference)} parts` },
            ]}
          />
        </div>
        <p className="mb-4 max-w-prose">{summary}</p>
        <Chart
          title={moving ? "Against the parts just before" : "Against the first parts"}
          summary={summary}
          height={320}
          option={option}
          dense
          onMark={([part]) => {
            if (part !== undefined) void go({ to: "/parts/$partId", params: { partId: part } });
          }}
          table={
            <SimpleTable
              head={["Part", "Date", "Distance, as a multiple of the limit"]}
              rows={points
                .filter((p) => ((moving ? p.moving : p.fixed) ?? 0) > 1)
                .map((p) => [p.part, day(p.date), fixed((moving ? p.moving : p.fixed) ?? 0, 2)])}
            />
          }
        />
        <p className="mt-3 max-w-prose text-sm text-muted">
          {moving
            ? "The comparison moves along, so this shows sudden oddities and forgets lasting changes."
            : "The comparison stays where it began, so a slow rise means the process no longer looks as it did."}
        </p>
      </Section>
      <Section title="Does it cry wolf?">
        <div className="grid *:min-w-0 gap-x-10 gap-y-6 lg:grid-cols-2">
          <SimpleTable
            head={["Limits set", "False alarms on unseen parts"]}
            rows={[
              ["The textbook way, on the parts it learned from", percent(alarms.textbook)],
              [
                <strong key="here">Here, on parts left out while learning</strong>,
                <strong key="rate">{percent(alarms.honest)}</strong>,
              ],
              ["Aimed for", percent(rate)],
            ]}
            save={{ title: "False alarms, two ways", summary: "On unseen parts of one stretch." }}
          />
          <div className="space-y-3 text-sm text-muted">
            <p>
              Both were tried on parts from the same stretch that they had not seen. With{" "}
              {count(data.families)} signals and {count(reference)} parts to learn from, the
              textbook chart knows its own parts by heart, and finds every new one strange.
            </p>
            <p>
              One signal stands for each family, and missing readings count as usual. So a sensor
              that goes silent does not show here.
            </p>
          </div>
        </div>
      </Section>
      <Section title="Furthest from usual">
        <SimpleTable
          head={["Part", "Date", "Distance", "Families that contribute most"]}
          rows={furthest.map((f) => [
            <Link
              key="part"
              to="/parts/$partId"
              params={{ partId: f.part }}
              className={`font-mono ${LINK}`}
            >
              {f.part}
            </Link>,
            day(f.date),
            fixed(f.distance, 2),
            <span key="families" className="flex flex-wrap gap-x-3">
              {f.families.map((s) => (
                <span key={s.signal}>
                  <Link
                    to="/signals"
                    search={{ signal: s.signal }}
                    hash="signal"
                    className={`font-mono ${LINK}`}
                  >
                    {s.signal}
                  </Link>{" "}
                  <span className="text-muted">{percent(s.share)}</span>
                </span>
              ))}
            </span>,
          ])}
          save={{
            title: "Parts furthest from usual",
            summary: "Against the parts just before each. Distances are multiples of the limit.",
          }}
        />
        <p className="mt-3 max-w-prose text-sm text-muted">
          An unusual part is not a failed one. The shares say where the distance comes from,
          measured against the first {count(reference)} parts, not why it is there.
        </p>
      </Section>
    </>
  );
}
