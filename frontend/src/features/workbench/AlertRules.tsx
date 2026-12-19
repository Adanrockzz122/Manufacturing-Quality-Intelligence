import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";

import { replayRule, type RuleReplay } from "../../api/client";
import { failureMonitorOptions } from "../../api/client/@tanstack/react-query.gen";
import { count, day, fixed } from "../../lib/format";
import { ChoiceField, RangeField, SelectField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import type { RuleSearch } from "./search";

const route = getRouteApi("/alerts");

export function AlertRules() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<RuleSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const { watch, distance, hold, families } = search;
  const rule = { watch, distance, hold, families };
  const query = useQuery({
    queryKey: ["alerts", rule],
    queryFn: async ({ signal }) =>
      (await replayRule({ body: rule, signal, throwOnError: true })).data,
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Alert rules">
        Say what is worth being told, and see when this rule would have told you, and how often it
        would have for nothing.
      </PageHeader>
      <Section title="Tell me when">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
          <ChoiceField
            label="Watch"
            value={watch}
            onChange={(next) => {
              set({ watch: next });
            }}
            options={[
              { value: "readings", label: "Readings" },
              { value: "measuring", label: "How often it is measured" },
            ]}
          />
          <RangeField
            label="Families that moved, at least"
            min={1}
            max={30}
            step={1}
            value={families}
            onChange={(next) => {
              set({ families: next });
            }}
            format={String}
          />
          <RangeField
            label={watch === "readings" ? "Distance from earlier" : "Change, at least"}
            min={1}
            max={6}
            step={0.5}
            value={distance}
            onChange={(next) => {
              set({ distance: next });
            }}
            format={(v) =>
              watch === "readings" ? `${fixed(v, 1)} deviations` : `${fixed(v * 10, 0)} points`
            }
          />
          <RangeField
            label="And stay moved for"
            min={1}
            max={6}
            step={1}
            value={hold}
            onChange={(next) => {
              set({ hold: next });
            }}
            format={(v) => `${v * 14} parts`}
          />
        </div>
      </Section>
      <Result query={query} what="the replay" height={[930, 1270]}>
        {(replay) => <Replayed replay={replay} day={search.day} set={set} />}
      </Result>
    </>
  );
}

function Replayed({
  replay,
  day: chosen,
  set,
}: {
  replay: RuleReplay;
  day?: string;
  set: (change: Partial<RuleSearch>) => void;
}) {
  const { alerts, by_chance: chance } = replay;
  const usual = `${fixed(chance.value, 0)} (${fixed(chance.low, 0)} to ${fixed(chance.high, 0)})`;
  return (
    <>
      <Section title="What it would have said">
        <p className="mb-5 max-w-prose">
          <strong className="font-semibold">
            {alerts.length === 1 ? "1 alert" : `${count(alerts.length)} alerts`}
          </strong>{" "}
          over the record. The same parts in a random order, where nothing lasts, gave {usual}.{" "}
          {alerts.length > chance.high
            ? "The rule sees more than chance."
            : alerts.length === 0
              ? "It may be too strict to tell you anything."
              : "Chance alone would do as much, so this rule is not worth having."}
        </p>
        {alerts.length > 0 && (
          <SimpleTable
            head={["Date", "From part", "Families", "One signal from each"]}
            rows={alerts.map((a) => [
              day(a.date),
              <Link
                key="part"
                to="/parts/$partId"
                params={{ partId: a.part }}
                className={`font-mono ${LINK}`}
              >
                {a.part}
              </Link>,
              count(a.signals.length),
              <span key="signals" className="flex flex-wrap gap-x-2 font-mono">
                {a.signals.slice(0, 8).map((s) => (
                  <Link key={s} to="/signals" search={{ signal: s }} hash="signal" className={LINK}>
                    {s}
                  </Link>
                ))}
                {a.signals.length > 8 && (
                  <span className="font-sans text-muted">and {a.signals.length - 8} more</span>
                )}
              </span>,
            ])}
            save={{ title: "Alerts of this rule", summary: `By chance: ${usual}.` }}
          />
        )}
        <p className="mt-4 max-w-prose text-sm text-muted">
          The rule looks at runs of {replay.run} parts, and needs {count(replay.learning)} parts
          before it can start. Choosing the rule that looks best on this record flatters it: judge
          it on parts it has not seen.
        </p>
      </Section>
      <Digest alerts={alerts} chosen={chosen} set={set} />
    </>
  );
}

/** What a message at the end of one day would have held. Nothing is sent anywhere. */
function Digest({
  alerts,
  chosen,
  set,
}: {
  alerts: RuleReplay["alerts"];
  chosen?: string;
  set: (change: Partial<RuleSearch>) => void;
}) {
  const rates = useQuery(failureMonitorOptions()).data?.alarms ?? [];
  const items = [
    ...alerts.map((a) => ({
      day: a.date.slice(0, 10),
      text: `${count(a.signals.length)} families moved, from part ${a.part}`,
    })),
    ...rates.map((a) => ({
      day: a.date.slice(0, 10),
      text: `The failure rate ${a.direction === "up" ? "rose" : "fell"}, noticed at part ${a.part}`,
    })),
  ];
  const days = [...new Set(items.map((i) => i.day))].toSorted();
  const shown = days.find((d) => d === chosen) ?? days.at(-1);
  return (
    <Section title="Daily digest">
      {shown === undefined ? (
        <Empty title="No day has anything to report">
          Loosen the rule to see what a digest would hold.
        </Empty>
      ) : (
        <>
          <SelectField
            label="Day"
            value={shown}
            onChange={(next) => {
              set({ day: next });
            }}
            options={days.map((d) => ({ value: d, label: day(d) }))}
          />
          <ul className="mt-4 max-w-prose list-disc space-y-1 pl-5">
            {items
              .filter((i) => i.day === shown)
              .map((i) => (
                <li key={i.text}>{i.text}</li>
              ))}
          </ul>
          <p className="mt-4 max-w-prose text-sm text-muted">
            Only days with something to say are listed. The digest stays inside the product: nothing
            is sent.
          </p>
        </>
      )}
    </Section>
  );
}
