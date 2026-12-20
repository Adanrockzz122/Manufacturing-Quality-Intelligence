import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";

import type { LinksCheck, PeriodRate, SignalDetail as Detail } from "../../api/client";
import {
  dataQualityOptions,
  signalDetailOptions,
  signalFamiliesOptions,
  signalOnsetsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { count, fixed, percent, periodName, reading, span } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ChoiceField, SwitchField } from "../../ui/filters";
import { Term } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { Notes } from "../records/Notes";
import type { SignalsSearch } from "../search";
import { describeLink, describeOnset, KIND_NAMES, linksLasted, shiftKind } from "../words";
import { driftOption, rangeOf, shareByBin, spreadOption, timeOption } from "./options";

interface Props {
  signal: string;
  periods: readonly PeriodRate[];
  threshold: number;
  /** Whether such differences lasted. Shown if this signal differs in failed parts. */
  lasted: LinksCheck | undefined;
  axis: "time" | "order";
  pins: readonly string[];
  pinned: boolean;
  canPin: boolean;
  set: (change: Partial<SignalsSearch>) => void;
}

export function SignalDetail({ signal, ...rest }: Props) {
  const query = useQuery(signalDetailOptions({ path: { signal } }));
  return (
    <Result query={query} what={signal} height={[1090, 1780]}>
      {(detail) =>
        detail.distinct <= 1 ? (
          <Empty title={`${signal} never changes`}>
            {detail.measurements[0]
              ? `Every part with a value reads ${reading(detail.measurements[0].value)}, so there is nothing to compare.`
              : "No part has a value for it."}
          </Empty>
        ) : (
          <Loaded key={signal} detail={detail} {...rest} />
        )
      }
    </Result>
  );
}

function Loaded({
  detail,
  periods,
  threshold,
  lasted,
  axis,
  pins,
  pinned,
  canPin,
  set,
}: Omit<Props, "signal"> & { detail: Detail }) {
  const { signal, measurements, periods: spread } = detail;
  const [every, setEvery] = useState(false);
  // Extra facts. The page does not wait for them.
  const families = useQuery(signalFamiliesOptions()).data;
  const gaps = useQuery(dataQualityOptions()).data?.gaps;
  const changes = useQuery(signalOnsetsOptions({ path: { signal } })).data?.changes;
  const twins = families?.twins[signal] ?? [];
  const alike = families?.likeness[signal]?.[0];
  const values = useMemo(() => measurements.map((m) => m.value), [measurements]);
  const usual = useMemo(() => rangeOf(values, false), [values]);
  const range = useMemo(() => (every ? rangeOf(values, true) : usual), [values, every, usual]);
  const overTime = useMemo(
    () => timeOption(measurements, periods, spread, range, axis, gaps, changes),
    [measurements, periods, spread, range, axis, gaps, changes],
  );
  const navigate = useNavigate();
  const openPart = (id: number) =>
    void navigate({ to: "/parts/$partId", params: { partId: id }, hash: signal });
  const bins = useMemo(() => shareByBin(measurements, range), [measurements, range]);
  const shares = useMemo(() => spreadOption(bins), [bins]);
  const drift = useMemo(() => driftOption(spread, threshold), [spread, threshold]);

  const compared = spread.filter((s) => s.shift_index !== null);
  const shifted = compared.filter((s) => s.shifted).length;
  const failed = measurements.filter((m) => m.failed).length;
  const link = sentence(describeLink(detail));

  return (
    <>
      {twins.length > 0 && (
        <p className="mb-5 max-w-prose text-sm">
          Moves with{" "}
          {twins.map((name, index) => (
            <span key={name}>
              {index > 0 && (index === twins.length - 1 ? " and " : ", ")}
              <Link
                from="/signals"
                to="/signals"
                search={(old) => ({ ...old, signal: name })}
                className={`font-mono ${LINK}`}
              >
                {name}
              </Link>
            </span>
          ))}
          . What they show together counts once, not {count(twins.length + 1)} times.
        </p>
      )}
      <dl className="mb-6 grid gap-x-10 gap-y-3 text-sm sm:grid-cols-3">
        <Fact term="Failed against passed, over all periods">
          <Term meaning="AUC is the chance that a failed part reads higher than a passed part from the same period. 0.5 means no difference.">
            {link}
          </Term>
          {detail.effect_q !== null && `, adjusted p ${probability(detail.effect_q)}`}
        </Fact>
        <Fact term="Shifts">
          Shifted in {shifted} of {compared.length} periods
        </Fact>
        {changes && (
          <Fact term="Dated changes">
            {changes.length === 0
              ? "None stands out"
              : changes.map((c) => (
                  <span key={c.part} className="block">
                    {sentence(describeOnset(c))}
                  </span>
                ))}
          </Fact>
        )}
        <Fact term="Measured on">
          {count(measurements.length)} parts. {percent(detail.missing)} have no value
          {alike !== undefined && (
            <>
              .{" "}
              <Term meaning="How strongly each part resembles the one before it: 0 is not at all, 1 is completely. Tests that treat parts as independent are too confident when this is high.">
                Likeness
              </Term>{" "}
              to the part before: {fixed(alike, 2)}
            </>
          )}
        </Fact>
      </dl>
      {lasted && detail.linked && <p className="mb-6 max-w-prose text-sm">{linksLasted(lasted)}</p>}

      <p className="mb-6 text-sm">
        <Link to="/challenge" search={{ signal }} className={LINK}>
          Challenge the difference
        </Link>
        {" or "}
        <Link to="/charts" search={{ signal }} className={LINK}>
          open a control chart
        </Link>
      </p>

      <Notes about={`signal:${signal}`} />

      <Chart
        title="Every part over time"
        summary={`${signal} for ${count(measurements.length)} parts, of which ${count(failed)} failed. ${link}.`}
        height={320}
        option={overTime}
        dense
        onMark={(value) => {
          if (value[2] !== undefined) openPart(value[2]);
        }}
        table={
          <SimpleTable
            head={["Period", "Dates", "Lower tenth", "Median", "Upper tenth", "Not measured"]}
            rows={spread.map((s) => {
              const period = periods[s.period];
              return [
                periodName(s.period),
                period ? span(period.start, period.end) : "",
                optional(s.low),
                optional(s.median),
                optional(s.high),
                percent(s.missing),
              ];
            })}
          />
        }
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <TimeLegend />
        <div className="flex flex-wrap items-end gap-3 print:hidden">
          <ChoiceField
            label="Across"
            value={axis}
            onChange={(next) => {
              set({ axis: next });
            }}
            options={[
              { value: "time", label: "Calendar" },
              { value: "order", label: "Part order" },
            ]}
          />
          <Button
            needs={!pinned && !canPin && "Unpin another first."}
            onClick={() => {
              set({ pins: pinned ? pins.filter((p) => p !== signal) : [...pins, signal] });
            }}
          >
            {pinned ? "Unpin" : "Pin to compare"}
          </Button>
        </div>
        {usual.beyond > 0 && (
          <div className="flex flex-wrap items-center gap-x-4">
            {!every && (
              <p className="text-sm text-muted">
                {count(usual.beyond)} extreme {usual.beyond === 1 ? "value is" : "values are"} off
                the charts
              </p>
            )}
            <SwitchField label="Show every value" value={every} onChange={setEvery} />
          </div>
        )}
      </div>

      <Extremes detail={detail} />

      <div className="mt-8 grid *:min-w-0 gap-x-10 gap-y-8 lg:grid-cols-2">
        <div>
          <Chart
            title="Where values lie"
            summary="Bars show the share of passed parts at each value, and the line shows failed parts."
            height={220}
            option={shares}
            table={
              <SimpleTable
                head={["Values from", "Passed", "Failed"]}
                rows={bins.from.map((from, bin) => [
                  reading(from),
                  percent(bins.passed[bin] ?? 0),
                  percent(bins.failed[bin] ?? 0),
                ])}
              />
            }
          />
          <p className="mt-2 text-xs text-muted">
            Bars: passed parts. Line: failed parts. This mixes all periods, so part of any
            difference may only reflect when the parts were made.
          </p>
        </div>
        <div>
          <Chart
            title="Shift in each period"
            summary={`It shifted in ${shifted} of ${compared.length} periods.`}
            height={220}
            option={drift}
            table={
              <SimpleTable
                head={["Period", "Shift index", "What changed"]}
                rows={compared.map((s) => [
                  periodName(s.period),
                  fixed(s.shift_index ?? 0, 2),
                  KIND_NAMES[shiftKind(s)],
                ])}
              />
            }
          />
          <p className="mt-2 text-xs text-muted">
            Each period against everything before it. A shift counts above the dashed line, at{" "}
            {threshold}.
          </p>
        </div>
      </div>
    </>
  );
}

/** The parts furthest from the middle. It also gives the keyboard a way to what a click on a dot does. */
function Extremes({ detail }: { detail: Detail }) {
  const furthest = useMemo(() => {
    const sorted = detail.measurements.map((m) => m.value).toSorted((a, b) => a - b);
    const middle = sorted[Math.floor(sorted.length / 2)] ?? 0;
    return detail.measurements
      .toSorted((a, b) => Math.abs(b.value - middle) - Math.abs(a.value - middle))
      .slice(0, 6);
  }, [detail]);
  return (
    <p className="mt-3 text-sm text-muted">
      Select a dot to open its part. Furthest from the middle:{" "}
      {furthest.map((m, index) => (
        <span key={m.part_id}>
          {index > 0 && ", "}
          <Link
            to="/parts/$partId"
            params={{ partId: m.part_id }}
            className={`font-mono ${LINK}`}
            aria-label={`Part ${m.part_id}, ${reading(m.value)}`}
          >
            {m.part_id}
          </Link>
        </span>
      ))}
      .
    </p>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function TimeLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <li className="flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-shift-0" aria-hidden="true" /> Passed
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rotate-45 bg-ink" aria-hidden="true" /> Failed
      </li>
      <li className="flex items-center gap-1.5">
        <span className="flex h-3 w-4 items-center bg-line" aria-hidden="true">
          <span className="h-0.5 w-full bg-muted" />
        </span>
        Middle 80% of each period, with its median
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-3 border-l-2 border-dashed border-accent" aria-hidden="true" /> Dated
        change
      </li>
    </ul>
  );
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const probability = (p: number) => (p < 0.001 ? "below 0.001" : fixed(p, 3));
const optional = (value: number | null) => (value === null ? "none" : reading(value));
