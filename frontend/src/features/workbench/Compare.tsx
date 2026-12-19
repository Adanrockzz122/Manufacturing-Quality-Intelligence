import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import type { Comparison, Stretch } from "../../api/client";
import {
  compareStretchesOptions,
  driftOptions,
  signalFamiliesOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { count, fixed, percent, span } from "../../lib/format";
import { SignalStrip } from "../../strip/SignalStrip";
import { ChoiceField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { SpanField } from "../../ui/SpanField";
import { describeShift, KIND_NAMES, shiftKind, shiftSteps } from "../words";
import type { CompareSearch } from "./search";

const route = getRouteApi("/compare");

const REFERENCES = {
  before: "Everything before",
  previous: "Just before, same length",
  window: "The 392 parts before",
  range: "A stretch I choose",
} as const;
const MEANING = {
  before:
    "A signal that moved once and stayed keeps counting as shifted, because the past still holds its old level.",
  previous: "Shows only what is new since the stretch just before.",
  window: "Forgets what is older than about two periods.",
  range: "For example a stretch that your team has approved as normal.",
};

export function Compare() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  // Looking at many stretches finds something striking sooner or later, so the looks are counted.
  const [looks, setLooks] = useState(1);
  const set = (change: Partial<CompareSearch>) => {
    setLooks((n) => n + 1);
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  };
  const parts = useQuery(driftOptions()).data?.periods.reduce((n, p) => n + p.parts, 0) ?? 1567;
  const to = Math.min(search.to, parts);
  const query = useQuery({
    ...compareStretchesOptions({
      query: {
        first: search.from,
        last: to,
        reference: search.reference,
        reference_first: search.refFrom,
        reference_last: Math.min(search.refTo, parts),
      },
    }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Compare stretches">
        Set any stretch of production against any other, instead of the eight fixed periods.
      </PageHeader>
      <Section title="What to compare">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
          <SpanField
            label="This stretch"
            value={[search.from, to]}
            onChange={([from, next]) => {
              set({ from, to: next });
            }}
            min={1}
            max={parts}
            least={40}
          />
          <ChoiceField
            label="Compared with"
            value={search.reference}
            onChange={(reference) => {
              set({ reference });
            }}
            options={(["before", "previous", "window", "range"] as const).map((value) => ({
              value,
              label: REFERENCES[value],
            }))}
          />
          {search.reference === "range" && (
            <SpanField
              label="Reference stretch"
              value={[search.refFrom, Math.min(search.refTo, parts)]}
              onChange={([refFrom, refTo]) => {
                set({ refFrom, refTo });
              }}
              min={1}
              max={parts}
              least={40}
            />
          )}
        </div>
        <p className="mt-4 max-w-prose text-sm text-muted">{MEANING[search.reference]}</p>
      </Section>
      <Result query={query} what="the comparison" height={[1470, 1700]}>
        {(data) => <Loaded data={data} looks={looks} />}
      </Result>
    </>
  );
}

function Loaded({ data, looks }: { data: Comparison; looks: number }) {
  const { signals, threshold, shifted, expected, reference, now } = data;
  const families = useQuery(signalFamiliesOptions()).data?.families;
  const largest = useMemo(
    () =>
      signals
        .filter((s) => s.shifted)
        .toSorted((a, b) => (b.shift_index ?? 0) - (a.shift_index ?? 0)),
    [signals],
  );
  const [selected, setSelected] = useState(0);
  const moved = new Set(largest.map((s) => s.signal));
  const groups = families?.filter((f) => f.signals.some((s) => moved.has(s))).length;
  const name = signals[selected]?.signal ?? "";
  return (
    <>
      <Section title="What differs">
        <p className="mb-2 max-w-prose">
          <strong className="font-semibold">{count(shifted)} signals shifted</strong>
          {groups !== undefined && shifted > 0 && `, in ${count(groups)} families`}.{" "}
          {expected
            ? `Scattered stretches of the same length had ${count(Math.round(expected.value))} (${count(Math.round(expected.low))} to ${count(Math.round(expected.high))}). ${shifted > expected.high ? "This one stands out." : "This one does not stand out."}`
            : data.overlap
              ? "The two stretches share parts, so no expected count can be given."
              : "There is too little history to say how many to expect anyway."}
        </p>
        <p className="mb-6 max-w-prose text-sm text-muted">
          Exploratory: you chose the stretches. This is look {count(looks)} since you opened the
          page, and the more you try, the sooner something seems to stand out.
        </p>
        <SignalStrip
          label="Shift of each signal between the two stretches"
          signals={signals.map((s) => ({ signal: s.signal, value: s.shift_index }))}
          steps={shiftSteps(threshold)}
          describe={describeShift(threshold)}
          gap="never measured in the reference"
          selected={selected}
          onSelect={setSelected}
          action={
            <Link to="/signals" search={{ signal: name }} hash="signal" className={LINK}>
              Open {name}
            </Link>
          }
        />
        <div className="mt-8">
          <SimpleTable
            head={["Stretch", "Parts", "Dates", "Failed", "Failure rate", "95% interval"]}
            rows={[row("This stretch", now), row("Reference", reference)]}
            save={{
              title: "Two stretches compared",
              summary: `${count(shifted)} signals shifted.`,
            }}
          />
          <p className="mt-2 max-w-prose text-sm text-muted">
            A different failure rate and shifted signals in the same stretch do not explain each
            other.
          </p>
        </div>
      </Section>
      {largest.length > 0 && (
        <Section title="Largest shifts">
          <SimpleTable
            head={["Signal", "Shift index", "Change in", "Not measured before", "Now"]}
            rows={largest.slice(0, 20).map((s) => [
              <Link
                key="link"
                to="/signals"
                search={{ signal: s.signal }}
                hash="signal"
                className={`font-mono ${LINK}`}
              >
                {s.signal}
              </Link>,
              fixed(s.shift_index ?? 0, 2),
              KIND_NAMES[shiftKind(s)],
              percent(s.missing_before ?? 0),
              percent(s.missing),
            ])}
            save={{
              title: "Signals that shifted most",
              summary: `${count(shifted)} signals shifted.`,
            }}
          />
        </Section>
      )}
    </>
  );
}

const row = (name: string, s: Stretch) => [
  name,
  `${count(s.first_part)} to ${count(s.last_part)} (${count(s.parts)})`,
  span(s.start, s.end),
  count(s.failures),
  percent(s.rate),
  `${percent(s.low)} to ${percent(s.high)}`,
];
