import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useLocation } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from "react";

import type { PartDetail } from "../../api/client";
import {
  declineOptions,
  partDetailOptions,
  partsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { count, fixed, moment, percent, periodName, reading, signed } from "../../lib/format";
import type { Steps } from "../../strip/layout";
import { SignalStrip } from "../../strip/SignalStrip";
import { Button } from "../../ui/Button";
import { ChoiceField } from "../../ui/filters";
import { HoldoutResult } from "../../ui/HoldoutResult";
import { Experimental, Term } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { BackLink, PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { Notes } from "../records/Notes";
import { describeSpread } from "../words";
import { reasonsOption } from "./options";
import { goingBack } from "../../app/places";

const queueRoute = getRouteApi("/queue/$partId");
const partsRoute = getRouteApi("/parts/$partId");
const SPREAD_STEPS: Steps = [1, 2, 3, 5];

interface Choices {
  results: boolean;
  usual: "before" | "whole";
}
interface View extends Choices {
  set: (change: Partial<Choices>) => void;
}

/** A part reached from the inspection queue. */
export function QueuePart() {
  const { partId } = queueRoute.useParams();
  const search = queueRoute.useSearch();
  const navigate = queueRoute.useNavigate();
  return (
    <Part
      partId={partId}
      view={{
        results: search.results,
        usual: search.usual,
        set: (change) =>
          void navigate({
            search: (old) => ({ ...old, ...change }),
            replace: true,
            resetScroll: false,
          }),
      }}
      back={() => {
        goingBack();
        void navigate({ to: "/queue", search });
      }}
    >
      <BackLink to="/queue" search={search}>
        Back to the queue
      </BackLink>
    </Part>
  );
}

/** Any part, scored or not. */
export function AnyPart() {
  const { partId } = partsRoute.useParams();
  const search = partsRoute.useSearch();
  const navigate = partsRoute.useNavigate();
  return (
    <Part
      partId={partId}
      view={{
        results: search.results || search.result !== "all",
        usual: search.usual,
        set: (change) =>
          void navigate({
            search: (old) => ({ ...old, ...change }),
            replace: true,
            resetScroll: false,
          }),
      }}
      back={() => {
        goingBack();
        void navigate({ to: "/parts", search });
      }}
    >
      <BackLink to="/parts" search={search}>
        Back to the parts
      </BackLink>
    </Part>
  );
}

function Part({
  partId,
  view,
  back,
  children,
}: {
  partId: number;
  view: View;
  back: () => void;
  children: ReactNode;
}) {
  const query = useQuery({
    ...partDetailOptions({ path: { part_id: partId }, query: { usual: view.usual } }),
    // Keeps the page still while the other comparison loads.
    placeholderData: (previous) => (previous?.part_id === partId ? previous : undefined),
  });
  const leave = useEffectEvent(back);

  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      // Escape first closes whatever is open on top of the page.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Nor does it throw away a note that is being written.
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select"))
        return;
      if (
        document.querySelector(
          "[role=dialog], [role=alertdialog], [role=listbox], [role=tooltip], [role=menu]",
        )
      )
        return;
      leave();
    };
    document.addEventListener("keydown", listen);
    return () => {
      document.removeEventListener("keydown", listen);
    };
  }, []);

  return (
    <>
      <PageHeader title={`Part ${partId}`} back={children}>
        {query.data
          ? `Tested ${moment(query.data.tested_at)}, ${query.data.tested_at.slice(0, 4)}.`
          : "How unusual was it, and how did the model score it?"}
      </PageHeader>
      <Result query={query} what={`part ${partId}`} height={[1650, 2370]}>
        {(part) => <Loaded key={part.part_id} part={part} view={view} />}
      </Result>
    </>
  );
}

function Loaded({ part, view }: { part: PartDetail; view: View }) {
  return (
    <>
      <TestResult failed={part.failed} view={view} />
      <p className="mb-6 text-sm">
        <Link to="/pair" search={{ first: part.part_id }} className={LINK}>
          Compare with other parts
        </Link>
      </p>
      <Notes about={`part:${part.part_id}`} />
      <Fingerprint part={part} view={view} />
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

function TestResult({ failed, view }: { failed: boolean; view: View }) {
  return (
    <div className="mb-8 flex min-h-8 flex-wrap items-center gap-3 text-sm">
      {view.results ? (
        <p>
          Testing found that it{" "}
          <strong className="font-semibold">{failed ? "failed" : "passed"}</strong>.
        </p>
      ) : (
        <Button
          onClick={() => {
            view.set({ results: true });
          }}
        >
          Show what testing found
        </Button>
      )}
    </div>
  );
}

function Fingerprint({ part, view }: { part: PartDetail; view: View }) {
  const signals = part.fingerprint;
  const furthest = useMemo(
    () =>
      signals
        .filter((s) => s.deviation !== null)
        .toSorted((a, b) => Math.abs(b.deviation ?? 0) - Math.abs(a.deviation ?? 0))
        .slice(0, 10),
    [signals],
  );
  // A dot on a signal's chart leads here with the name of that signal.
  const { hash } = useLocation();
  const [selected, setSelected] = useState(() => {
    const asked = signals.findIndex((s) => s.signal === hash);
    const first = signals.findIndex((s) => s.signal === furthest[0]?.signal);
    return Math.max(0, asked === -1 ? first : asked);
  });
  const strip = useMemo(
    () =>
      signals.map((s) => ({
        signal: s.signal,
        value: s.deviation,
        gap:
          s.value === null
            ? "not measured"
            : part.usual === "before" && part.period === 0
              ? "no earlier history"
              : "nothing to compare with",
      })),
    [signals, part.usual, part.period],
  );
  const name = signals[selected]?.signal ?? "";
  const unmeasured = signals.filter((s) => s.value === null).length;
  return (
    <Section title="Distance from usual">
      <p className="mb-5 max-w-prose text-sm text-muted">
        Each tick is one signal, and shows how far this part sits from the usual range of passed
        parts. {count(unmeasured)} of {count(signals.length)} signals were not measured on it.
      </p>
      <div className="mb-5">
        <ChoiceField
          label="Usual means"
          value={view.usual}
          onChange={(usual) => {
            view.set({ usual });
          }}
          options={[
            { value: "before", label: `Before ${periodName(part.period).toLowerCase()}` },
            { value: "whole", label: "Over the whole record" },
          ]}
        />
        <p className="mt-2 max-w-prose text-sm text-muted">
          {part.usual === "before"
            ? part.period === 0
              ? "This part is from the first period, so there is no earlier history to compare it with."
              : "Only parts from earlier periods set the usual range, as it would have been known then."
            : "Parts made later help to set this usual range. Nobody could have known it at the time."}
        </p>
      </div>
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
      <div className="mt-8 grid *:min-w-0 gap-x-10 gap-y-6 lg:grid-cols-[3fr_2fr]">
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
  const declined = useQuery(declineOptions()).data?.parts.some(
    (p) => p.part === part.part_id && p.declined,
  );
  const option = useMemo(() => reasonsOption(reasons), [reasons]);
  const raised = reasons.filter((r) => r.contribution > 0);
  const lowered = reasons.filter((r) => r.contribution < 0);
  return (
    <div className="grid *:min-w-0 gap-x-10 gap-y-6 lg:grid-cols-[2fr_3fr]">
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
        {declined && (
          <p className="max-w-prose border-l-2 border-ink pl-4 text-sm">
            <strong className="font-semibold">The queue gives this part no score.</strong> It is
            unlike every part the model learned from, so the figure above has no basis. It is shown
            here only to explain what the model did.
          </p>
        )}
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
