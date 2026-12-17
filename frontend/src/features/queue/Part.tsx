import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

import type { Deviation, PartDetail } from "../../api/client";
import { partDetailOptions, partsOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { count, fixed, moment, percent, reading, signed } from "../../lib/format";
import type { Steps } from "../../strip/layout";
import { SignalStrip } from "../../strip/SignalStrip";
import { Button } from "../../ui/Button";
import { HoldoutResult } from "../../ui/HoldoutResult";
import { Experimental, Term } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { describeSpread } from "../words";
import { reasonsOption } from "./options";

const route = getRouteApi("/queue/$partId");
const SPREAD_STEPS: Steps = [1, 2, 3, 5];

export function Part() {
  const { partId } = route.useParams();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const query = useQuery(partDetailOptions({ path: { part_id: partId } }));

  useEffect(() => {
    const back = (event: KeyboardEvent) => {
      // Escape first closes whatever is open on top of the page.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("[role=dialog], [role=listbox], [role=tooltip]")) return;
      void navigate({ to: "/queue", search });
    };
    document.addEventListener("keydown", back);
    return () => {
      document.removeEventListener("keydown", back);
    };
  }, [navigate, search]);

  return (
    <>
      <p className="mb-4 text-sm">
        <Link to="/queue" search={search} className={LINK}>
          Back to the queue
        </Link>
      </p>
      <PageHeader title={`Part ${partId}`}>
        {query.data
          ? `Tested ${moment(query.data.tested_at)}, ${query.data.tested_at.slice(0, 4)}.`
          : "How unusual was it, and how did the model score it?"}
      </PageHeader>
      <Result query={query} what={`part ${partId}`} height={900}>
        {(part) => <Loaded key={part.part_id} part={part} />}
      </Result>
    </>
  );
}

function Loaded({ part }: { part: PartDetail }) {
  return (
    <>
      <TestResult failed={part.failed} />
      <Fingerprint signals={part.fingerprint} />
      <Section title="Risk score" badge={<Experimental />}>
        <HoldoutResult caution={part.caution} />
        <div className="mt-6">
          {part.score ? (
            <Score part={part} score={part.score} />
          ) : (
            <Empty title="This part has no score">
              It is one of the earliest parts, which trained the first model. A score from a model
              that has already seen the answer would mean nothing.
            </Empty>
          )}
        </div>
      </Section>
    </>
  );
}

function TestResult({ failed }: { failed: boolean }) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  return (
    <div className="mb-8 flex min-h-8 flex-wrap items-center gap-3 text-sm">
      {search.results ? (
        <p>
          Testing found that it{" "}
          <strong className="font-semibold">{failed ? "failed" : "passed"}</strong>.
        </p>
      ) : (
        <Button
          onClick={() =>
            void navigate({
              search: (old) => ({ ...old, results: true }),
              replace: true,
              resetScroll: false,
            })
          }
        >
          Show what testing found
        </Button>
      )}
    </div>
  );
}

function Fingerprint({ signals }: { signals: readonly Deviation[] }) {
  const furthest = useMemo(
    () =>
      signals
        .filter((s) => s.deviation !== null)
        .toSorted((a, b) => Math.abs(b.deviation ?? 0) - Math.abs(a.deviation ?? 0))
        .slice(0, 10),
    [signals],
  );
  const [selected, setSelected] = useState(() =>
    Math.max(
      0,
      signals.findIndex((s) => s.signal === furthest[0]?.signal),
    ),
  );
  const strip = useMemo(
    () =>
      signals.map((s) => ({
        signal: s.signal,
        value: s.deviation,
        gap: s.value === null ? "not measured" : "differs from a signal that hardly ever changes",
      })),
    [signals],
  );
  const name = signals[selected]?.signal ?? "";
  const unmeasured = signals.filter((s) => s.value === null).length;
  return (
    <Section title="Distance from usual">
      <p className="mb-5 max-w-prose text-sm text-muted">
        Each tick is one signal, and shows how far this part sits from the usual range of passed
        parts. {count(unmeasured)} of {count(signals.length)} signals were not measured on it.
      </p>
      <SignalStrip
        label="Distance of each signal from usual"
        signals={strip}
        steps={SPREAD_STEPS}
        describe={describeSpread}
        gap="not measured, or nothing to compare with"
        selected={selected}
        onSelect={setSelected}
        action={
          <Link to="/signals" search={{ signal: name }} hash="signal" className={LINK}>
            Open {name}
          </Link>
        }
      />
      <div className="mt-8 grid gap-x-10 gap-y-6 lg:grid-cols-[3fr_2fr]">
        <div>
          <h3 className="mb-2 font-medium">Furthest from usual</h3>
          <SimpleTable
            head={["Signal", "Reading", "Distance"]}
            rows={furthest.map((s) => [
              <Link
                key="link"
                to="/signals"
                search={{ signal: s.signal }}
                hash="signal"
                className={`font-mono ${LINK}`}
              >
                {s.signal}
              </Link>,
              s.value === null ? "" : reading(s.value),
              describeSpread(s.deviation ?? 0),
            ])}
          />
        </div>
        <div className="space-y-3 text-sm text-muted">
          <h3 className="font-medium text-ink">How to read this</h3>
          <p>
            One{" "}
            <Term meaning="A standard deviation, estimated from the middle half of passed parts so that a few extreme values do not stretch it.">
              spread
            </Term>{" "}
            is how much passed parts normally vary. With 590 signals, most parts are far from usual
            on several.
          </p>
          <p>
            Being unusual is not the same as failing. Most of the unusual parts in this data passed.
          </p>
        </div>
      </div>
    </Section>
  );
}

function Score({ part, score }: { part: PartDetail; score: NonNullable<PartDetail["score"]> }) {
  const { reasons } = part;
  const ranked = useQuery(partsOptions({ query: { scored_by: score.scored_by, limit: 1 } }));
  const option = useMemo(() => reasonsOption(reasons), [reasons]);
  const raised = reasons.filter((r) => r.contribution > 0);
  const lowered = reasons.filter((r) => r.contribution < 0);
  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[2fr_3fr]">
      <div className="space-y-4">
        <dl className="flex gap-10">
          <div>
            <dt className="text-sm text-muted">Risk score</dt>
            <dd className="text-lg font-semibold tabular-nums">{percent(score.risk)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Rank</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {count(score.risk_rank)}
              {ranked.data && (
                <span className="text-sm font-normal text-muted">
                  {" "}
                  of {count(ranked.data.total)}
                </span>
              )}
            </dd>
          </div>
        </dl>
        <p className="max-w-prose text-sm">
          Of the ten signals that counted most,{" "}
          {raised.length > 0 ? `${names(raised)} raised the score` : "none raised the score"}
          {lowered.length > 0 && `, and ${names(lowered)} lowered it`}.
        </p>
        <p className="max-w-prose text-sm text-muted">
          This describes how the model reached its number. It does not say what caused anything, and
          the model itself was not shown to work on parts like these.
        </p>
      </div>
      <Chart
        title="What moved the score"
        summary={`${reasons.map((r) => `${r.signal} ${signed(r.contribution)}`).join(", ")}.`}
        height={320}
        option={option}
        table={
          <SimpleTable
            head={["Signal", "Contribution", "Effect"]}
            rows={reasons.map((r) => [
              r.signal,
              fixed(r.contribution, 3),
              r.contribution > 0 ? "Raised the score" : "Lowered the score",
            ])}
          />
        }
      />
    </div>
  );
}

const listed = new Intl.ListFormat("en-GB");
const names = (reasons: readonly { signal: string }[]) =>
  listed.format(reasons.map((r) => r.signal));
