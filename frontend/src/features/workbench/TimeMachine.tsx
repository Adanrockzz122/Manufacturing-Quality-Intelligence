import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useMemo, useState } from "react";

import type { Checkpoint, KnownRate, Moment, SignalDetail } from "../../api/client";
import {
  replayMomentOptions,
  replayOptions,
  signalDetailOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { linesOption } from "../../charts/lines";
import { count, day, moment, percent, reading } from "../../lib/format";
import { SignalStrip } from "../../strip/SignalStrip";
import { Button } from "../../ui/Button";
import { RangeField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { SIGNAL_NAMES } from "../search";
import { describeShift, shiftSteps } from "../words";
import type { TimeSearch } from "./search";

const route = getRouteApi("/time");
const PACE = 2500;
const THRESHOLD = 0.2;

export function TimeMachine() {
  const query = useQuery(replayOptions());
  return (
    <>
      <PageHeader title="Time machine">
        See the record as it stood on any of these days. Nothing that came later is used, not even
        to decide what is usual.
      </PageHeader>
      <Result query={query} what="the timeline" height={[1235, 1730]}>
        {(moments) => <Loaded moments={moments} />}
      </Result>
    </>
  );
}

function Loaded({ moments }: { moments: readonly Checkpoint[] }) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<TimeSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const at = Math.min(search.at, moments.length) - 1;
  const here = moments[at];
  const [playing, setPlaying] = useState(false);
  const running = playing && at < moments.length - 1;
  const step = useEffectEvent(() => {
    set({ at: at + 2 });
  });
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      step();
    }, PACE);
    return () => {
      clearInterval(timer);
    };
  }, [running]);

  const query = useQuery({
    ...replayMomentOptions({ path: { parts: here?.parts ?? 1 }, query: { delay: search.delay } }),
    enabled: here !== undefined,
    placeholderData: keepPreviousData,
  });
  if (!here) return null;
  return (
    <>
      <Section title={`You are in ${day(here.date)}`}>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <Button
            look="primary"
            onClick={() => {
              if (!running && at === moments.length - 1) set({ at: 1 });
              setPlaying(!running);
            }}
          >
            {running ? "Pause" : "Play"}
          </Button>
          <RangeField
            label="Day"
            min={1}
            max={moments.length}
            step={1}
            value={at + 1}
            onChange={(next) => {
              setPlaying(false);
              set({ at: next });
            }}
            format={(next) => day(moments[next - 1]?.date ?? here.date)}
          />
          <RangeField
            label="Days until a result is known"
            min={0}
            max={14}
            step={1}
            value={search.delay}
            onChange={(delay) => {
              set({ delay });
            }}
            format={(days) => (days === 1 ? "1 day" : `${days} days`)}
          />
        </div>
        <p className="mt-3 max-w-prose text-sm text-muted">
          The delay is your assumption. SECOM does not say how long testing took to report.
        </p>
      </Section>
      <Result query={query} what="this day" height={[760, 1165]}>
        {(data) => <Then data={data} before={moments[at - 1]} set={set} signal={search.signal} />}
      </Result>
      <Section title="What was seen, and when">
        <Found moments={moments} at={at} />
      </Section>
    </>
  );
}

const rate = (known: KnownRate | null) =>
  known
    ? `${percent(known.rate)} (${percent(known.low)} to ${percent(known.high)})`
    : "Nothing known yet";

function Then({
  data,
  before,
  signal,
  set,
}: {
  data: Moment;
  before: Checkpoint | undefined;
  signal: string;
  set: (change: Partial<TimeSearch>) => void;
}) {
  const selected = Math.max(0, SIGNAL_NAMES.indexOf(signal));
  const detail = useQuery(signalDetailOptions({ path: { signal } }));
  return (
    <Section title="What was known">
      <dl className="mb-8 grid *:min-w-0 gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        <Fact term="Parts measured" value={count(data.parts)}>
          {before && `${count(data.parts - before.parts)} since ${day(before.date)}`}
        </Fact>
        <Fact term="Failure rate so far" value={rate(data.so_far)}>
          results until {moment(data.results_until)}
        </Fact>
        <Fact term={`Among the latest ${count(data.window)}`} value={rate(data.recent)}>
          of those with a result
        </Fact>
        <Fact term="Signals shifted" value={count(data.shifted)}>
          {data.expected
            ? `scattered stretches had ${count(Math.round(data.expected.value))} (${count(Math.round(data.expected.low))} to ${count(Math.round(data.expected.high))})`
            : "too early to say how many to expect"}
        </Fact>
      </dl>
      <p className="mb-6 max-w-prose" role="status">
        {data.events.length === 0
          ? "No date stood out yet."
          : `${data.events.length === 1 ? "One date stood out" : `${count(data.events.length)} dates stood out`}: ${data.events.map((e) => `around ${day(e.date)}, with ${count(e.families)} families where ${count(e.limit)} are needed`).join("; ")}.`}
      </p>
      <SignalStrip
        label="Shift of the latest parts against everything before them"
        signals={data.signals.map((s) => ({ signal: s.signal, value: s.shift_index }))}
        steps={shiftSteps(THRESHOLD)}
        describe={describeShift(THRESHOLD)}
        gap="never measured by then"
        selected={selected}
        onSelect={(index) => {
          set({ signal: SIGNAL_NAMES[index] });
        }}
      />
      <div className="mt-8">
        <Result query={detail} what={signal} height={260}>
          {(found) => <SoFar detail={found} data={data} />}
        </Result>
      </div>
    </Section>
  );
}

function SoFar({ detail, data }: { detail: SignalDetail; data: Moment }) {
  const option = useMemo(() => {
    const seen = detail.measurements.filter((m) => m.part_id <= data.part);
    const known = (at: string) => at <= data.results_until;
    const at = (m: (typeof seen)[number]) => [m.part_id, m.value];
    return linesOption(
      [
        {
          name: "Passed",
          look: "grey",
          dots: true,
          points: seen.filter((m) => known(m.tested_at) && !m.failed).map(at),
        },
        {
          name: "Result not known yet",
          look: "accent",
          dots: true,
          points: seen.filter((m) => !known(m.tested_at)).map(at),
        },
        {
          name: "Failed",
          dots: true,
          diamonds: true,
          points: seen.filter((m) => known(m.tested_at) && m.failed).map(at),
        },
      ],
      {
        x: (v) => `Part ${Math.round(v)}`,
        y: reading,
        bands: [{ from: data.window_start, to: data.part, name: "Latest" }],
      },
    );
  }, [detail, data]);
  return (
    <Chart
      title={`${detail.signal}, as far as it went`}
      summary={`${detail.signal} up to part ${data.part}. Results are known until ${day(data.results_until)}.`}
      height={240}
      option={option}
      dense
      table={
        <SimpleTable
          head={["Part", "Reading"]}
          rows={detail.measurements
            .filter((m) => m.part_id <= data.part)
            .slice(-50)
            .map((m) => [m.part_id, reading(m.value)])}
        />
      }
    />
  );
}

function Found({ moments, at }: { moments: readonly Checkpoint[]; at: number }) {
  return (
    <>
      <p className="mb-4 max-w-prose text-sm text-muted">
        Each row is one day. Its dates were found with only the parts made by then. A date that
        comes and goes was never certain.
      </p>
      <SimpleTable
        head={["On", "Parts", "Signals shifted", "Dates that stood out"]}
        rows={moments
          .slice(0, at + 1)
          .map((m) => [
            day(m.date),
            count(m.parts),
            count(m.shifted),
            m.events.length === 0
              ? "None"
              : m.events.map((e) => `${day(e.date)} (${count(e.families)})`).join(", "),
          ])}
        save={{ title: "Dates seen on each day", summary: "Families in brackets." }}
      />
      <p className="mt-3 text-sm">
        <Link to="/changes" className={LINK}>
          Compare with what the whole record shows
        </Link>
      </p>
    </>
  );
}

function Fact({
  term,
  value,
  children,
}: {
  term: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-sm text-muted">{term}</dt>
      <dd>
        <span className="text-md font-semibold tabular-nums">{value}</span>
        <span className="block text-xs text-muted">{children}</span>
      </dd>
    </div>
  );
}
