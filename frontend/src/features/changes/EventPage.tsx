import { useQueries, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";

import type { Event, Families, Onsets, Overview } from "../../api/client";
import {
  oneEventOptions,
  onsetsOptions,
  overviewOptions,
  recordsOptions,
  signalFamiliesOptions,
  similarEventsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { count, day, fixed, moment, percent, reading } from "../../lib/format";
import { Button } from "../../ui/Button";
import { LINK } from "../../ui/link";
import { BackLink, PageHeader, Section } from "../../ui/page";
import { problemIn } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Failed, Loading } from "../../ui/states";
import { Notes, useRecords } from "../records/Notes";
import { describeEvent } from "../words";
import { Problem } from "../../ui/Problem";

const route = getRouteApi("/changes/$event");

const BACK = <BackLink to="/changes">Back to all changes</BackLink>;

export function EventPage() {
  const { event } = route.useParams();
  const results = useQueries({
    queries: [
      oneEventOptions({ path: { event } }),
      onsetsOptions(),
      signalFamiliesOptions(),
      overviewOptions(),
    ],
  });
  const [found, onsets, families, overview] = results;
  const failed = results.find((query) => query.isError);
  return (
    <>
      {!found.data && <p className="mb-6">{BACK}</p>}
      {failed ? (
        <Failed title="Could not load this event">{problemIn(failed.error)}</Failed>
      ) : found.isSuccess && onsets.isSuccess && families.isSuccess && overview.isSuccess ? (
        <Loaded
          event={found.data}
          onsets={onsets.data}
          families={families.data}
          periods={overview.data.periods}
        />
      ) : (
        <Loading label="Loading the event" height={[1500, 1750]} />
      )}
    </>
  );
}

/** What is already known about this event, and about anything like it. */
function Memory({ event }: { event: Event }) {
  const about = `event:${event.event}`;
  const cases = useQuery(recordsOptions({ query: { about, kind: "case" } })).data ?? [];
  const similar = useQuery(similarEventsOptions({ path: { event: event.event } })).data ?? [];
  const navigate = useNavigate();
  const { write, problem } = useRecords();
  const question = `What changed around ${day(event.date)}?`;
  return (
    <Section title="What we know already">
      <Notes about={about} />
      <h3 className="mb-2 font-medium">Cases</h3>
      <ul className="mb-3 space-y-1 text-sm">
        {cases.map((c) => (
          <li key={c.id}>
            <Link to="/cases/$caseId" params={{ caseId: c.id }} className={LINK}>
              {c.title}
            </Link>{" "}
            ({c.status})
          </li>
        ))}
      </ul>
      <Button
        busy={write.isPending}
        onClick={() => {
          write.mutate(
            {
              body: {
                title: question,
                about,
                status: "open",
                content: {
                  kind: "case",
                  question,
                  evidence: [
                    {
                      title: `Event around ${day(event.date)}`,
                      address: `/changes/${event.event}`,
                      summary: describeEvent(event),
                    },
                  ],
                  signature: event.readings,
                },
              },
            },
            {
              onSuccess: (saved) =>
                void navigate({ to: "/cases/$caseId", params: { caseId: saved.id } }),
            },
          );
        }}
      >
        Open a case
      </Button>
      <Problem className="">{problem}</Problem>
      <h3 className="mt-6 mb-2 font-medium">Has anything like it happened before?</h3>
      {similar.length === 0 ? (
        <p className="text-sm text-muted">There is no other event or case to compare it with.</p>
      ) : (
        <SimpleTable
          head={["Earlier", "Signals in common", "By chance", "What was decided"]}
          rows={similar.map((s) => [
            s.case !== null ? (
              <Link key="case" to="/cases/$caseId" params={{ caseId: s.case }} className={LINK}>
                {s.title}
              </Link>
            ) : s.event !== null ? (
              <Link key="event" to="/changes/$event" params={{ event: s.event }} className={LINK}>
                {s.title}
              </Link>
            ) : (
              s.title
            ),
            `${count(s.shared)} of ${count(s.of)}`,
            `about ${fixed(s.by_chance, 1)}${s.p < 0.01 ? "" : ", so no more than chance"}`,
            s.decision || "Nothing yet",
          ])}
          save={{ title: "Similar events", summary: "Signals in common with this event." }}
        />
      )}
      <p className="mt-2 max-w-prose text-sm text-muted">
        Alike signals do not mean the same reason. Look at what differs before borrowing an old
        answer.
      </p>
    </Section>
  );
}

function Loaded({
  event,
  onsets,
  families,
  periods,
}: {
  event: Event;
  onsets: Onsets;
  families: Families;
  periods: Overview["periods"];
}) {
  const changed = new Set(event.readings);
  const groups = families.families
    .map((family) => ({ ...family, changed: family.signals.filter((s) => changed.has(s)) }))
    .filter((family) => family.changed.length > 0)
    .toSorted((a, b) => b.changed.length - a.changed.length);
  const at = (signal: string) =>
    onsets.signals
      .find((s) => s.signal === signal)
      ?.changes.find((c) => c.part >= event.part_first && c.part <= event.part_last);
  const period = periods.findIndex((p) => event.date >= p.start && event.date <= p.end);
  return (
    <>
      <PageHeader title={`Around ${day(event.date)}`} back={BACK}>
        {describeEvent(event)}
      </PageHeader>
      <Section title="What changed">
        <dl className="mb-6 grid gap-x-10 gap-y-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Parts</dt>
            <dd>
              <Link
                to="/parts/$partId"
                params={{ partId: event.part_first }}
                className={`font-mono ${LINK}`}
              >
                {event.part_first}
              </Link>{" "}
              to{" "}
              <Link
                to="/parts/$partId"
                params={{ partId: event.part_last }}
                className={`font-mono ${LINK}`}
              >
                {event.part_last}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Time</dt>
            <dd>
              {moment(event.date_first)} to {moment(event.date_last)}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Families that changed</dt>
            <dd>
              {count(event.families)}, where {count(event.limit)} are needed to stand out
            </dd>
          </div>
        </dl>
        {groups.length > 0 && (
          <SimpleTable
            head={["Family stands for", "Changed", "In family", "Date", "Median before", "After"]}
            rows={groups.map((family) => {
              const signal = changed.has(family.representative)
                ? family.representative
                : (family.changed[0] ?? family.representative);
              const onset = at(signal);
              return [
                <Link
                  key="link"
                  to="/signals"
                  search={{ signal }}
                  hash="signal"
                  className={`font-mono ${LINK}`}
                >
                  {signal}
                </Link>,
                count(family.changed.length),
                count(family.signals.length),
                onset ? day(onset.date) : "",
                onset ? reading(onset.before) : "",
                onset ? reading(onset.after) : "",
              ];
            })}
            save={{ title: `Event around ${day(event.date)}`, summary: describeEvent(event) }}
          />
        )}
        {event.measuring.length > 0 && (
          <div className="mt-6 text-sm">
            <h3 className="mb-1 font-medium">Measured more or less often</h3>
            <p className="max-w-prose font-mono text-muted">{event.measuring.join(" ")}</p>
          </div>
        )}
      </Section>
      <Memory event={event} />
      <Section title="What this does not say">
        <ul className="max-w-prose list-disc space-y-2 pl-5 text-sm">
          <li>Why anything changed. SECOM has no log of maintenance, materials or settings.</li>
          <li>That these signals are connected. They may only share a date.</li>
          <li>
            That failures are explained by it.{" "}
            {period >= 0 && (
              <>
                In this period {percent(periods[period]?.rate ?? 0)} of parts failed.{" "}
                <Link to="/overview" search={{ period: period + 1 }} className={LINK}>
                  See the period
                </Link>
              </>
            )}
          </li>
        </ul>
      </Section>
    </>
  );
}
