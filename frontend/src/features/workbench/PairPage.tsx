import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import type { Pair } from "../../api/client";
import { comparePartsOptions, neighboursOptions } from "../../api/client/@tanstack/react-query.gen";
import { count, fixed, moment, reading } from "../../lib/format";
import type { Steps } from "../../strip/layout";
import { SignalStrip } from "../../strip/SignalStrip";
import { RangeField, SwitchField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { PartField } from "../../ui/PartField";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import type { PairSearch } from "./search";

const route = getRouteApi("/pair");
const STEPS: Steps = [1, 2, 3, 5];

export function PairPage() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<PairSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const query = useQuery({
    ...comparePartsOptions({ path: { first: search.first }, query: { second: search.second } }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Compare parts">
        What is different about this one? Set a part against another, or against the passed parts of
        its time.
      </PageHeader>
      <Section title="Which parts">
        <div className="flex flex-wrap items-end gap-6">
          <PartField
            label="Part"
            value={search.first}
            onChange={(first) => {
              if (first !== undefined) set({ first });
            }}
          />
          <PartField
            label="Against part (empty: passed parts of its period)"
            value={search.second}
            onChange={(second) => {
              set({ second });
            }}
          />
        </div>
      </Section>
      <Result query={query} what="the comparison" height={[875, 1095]}>
        {(pair) => <Loaded key={`${pair.first}-${pair.second ?? ""}`} pair={pair} />}
      </Result>
      <Alike search={search} set={set} />
    </>
  );
}

function Loaded({ pair }: { pair: Pair }) {
  const furthest = useMemo(
    () =>
      pair.signals
        .map((s, index) => ({ ...s, index }))
        .filter((s) => s.difference !== null)
        .toSorted((a, b) => Math.abs(b.difference ?? 0) - Math.abs(a.difference ?? 0)),
    [pair],
  );
  const [selected, setSelected] = useState(furthest[0]?.index ?? 0);
  const name = pair.signals[selected]?.signal ?? "";
  const { apart, usual_apart: usual } = pair;
  const typical = `${count(Math.round(usual.value))} (${count(Math.round(usual.low))} to ${count(Math.round(usual.high))})`;
  return (
    <Section title={`Part ${pair.first} against ${pair.against}`}>
      <p className="mb-6 max-w-prose">
        They lie more than three spreads apart on{" "}
        <strong className="font-semibold">{count(apart)} signals</strong>. Random parts made around
        the same time do so on {typical}.{" "}
        {apart > usual.high
          ? "These two are unusually different."
          : "So these two differ about as much as any."}
      </p>
      <SignalStrip
        label="Difference on each signal"
        signals={pair.signals.map((s) => ({ signal: s.signal, value: s.difference }))}
        steps={STEPS}
        describe={(value) =>
          `${fixed(Math.abs(value), 1)} spreads ${value < 0 ? "lower" : "higher"} in part ${pair.first}`
        }
        gap="not measured on both, or never changes"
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
          head={["Signal", `Part ${pair.first}`, "The other", "Apart by"]}
          rows={furthest.slice(0, 12).map((s) => [
            <Link
              key="link"
              to="/signals"
              search={{ signal: s.signal }}
              hash="signal"
              className={`font-mono ${LINK}`}
            >
              {s.signal}
            </Link>,
            s.first === null ? "" : reading(s.first),
            s.second === null ? "" : reading(s.second),
            `${fixed(Math.abs(s.difference ?? 0), 1)} spreads`,
          ])}
          save={{
            title: `Where part ${pair.first} differs most`,
            summary: `More than three spreads apart on ${count(apart)} signals. Random pairs: ${typical}.`,
          }}
        />
      </div>
    </Section>
  );
}

function Alike({
  search,
  set,
}: {
  search: PairSearch;
  set: (change: Partial<PairSearch>) => void;
}) {
  const query = useQuery({
    ...neighboursOptions({
      path: { part_id: search.first },
      query: { days: search.days, show_results: search.results },
    }),
    placeholderData: keepPreviousData,
    retry: false,
  });
  return (
    <Section title={`Parts most like part ${search.first}`}>
      <div className="mb-5 flex flex-wrap items-end gap-8">
        <RangeField
          label="Made within"
          min={1}
          max={30}
          step={1}
          value={search.days}
          onChange={(days) => {
            set({ days });
          }}
          format={(v) => (v === 1 ? "1 day" : `${v} days`)}
        />
        <SwitchField
          label="Show what testing found"
          value={search.results}
          onChange={(results) => {
            set({ results });
          }}
        />
      </div>
      <Result query={query} what="similar parts" height={[290, 310]}>
        {(found) => (
          <>
            <SimpleTable
              head={[
                "Part",
                "Tested",
                "Distance",
                ...(search.results ? ["Testing found"] : []),
                "Compare",
              ]}
              rows={found.nearest.map((n) => [
                <Link
                  key="link"
                  to="/parts/$partId"
                  params={{ partId: n.part_id }}
                  className={`font-mono ${LINK}`}
                >
                  {n.part_id}
                </Link>,
                moment(n.tested_at),
                fixed(n.distance, 2),
                ...(search.results ? [n.failed ? "Failed" : "Passed"] : []),
                <button
                  key="compare"
                  type="button"
                  className={LINK}
                  aria-label={`What still differs from part ${n.part_id}`}
                  onClick={() => {
                    set({ second: n.part_id });
                  }}
                >
                  What still differs
                </button>,
              ])}
            />
            <p className="mt-3 max-w-prose text-sm text-muted">
              Chosen from {count(found.candidates)} parts, by one signal for each of{" "}
              {count(found.families)} families. A distance of 1 is typical for two parts of that
              time. With so many signals every part is far from every other, so even the nearest are
              rarely close. Parts that look alike were not shown to share a result.
            </p>
          </>
        )}
      </Result>
    </Section>
  );
}
