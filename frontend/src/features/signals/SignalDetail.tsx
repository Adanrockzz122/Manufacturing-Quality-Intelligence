import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";

import type { LinksCheck, PeriodRate, SignalDetail as Detail } from "../../api/client";
import { signalDetailOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { count, fixed, percent, periodName, reading, span } from "../../lib/format";
import { SwitchField } from "../../ui/filters";
import { Term } from "../../ui/labels";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { describeLink, linksLasted } from "../words";
import { driftOption, rangeOf, shareByBin, spreadOption, timeOption } from "./options";

interface Props {
  signal: string;
  periods: readonly PeriodRate[];
  threshold: number;
  /** Whether such differences lasted. Shown if this signal differs in failed parts. */
  lasted: LinksCheck | undefined;
}

export function SignalDetail({ signal, periods, threshold, lasted }: Props) {
  const query = useQuery(signalDetailOptions({ path: { signal } }));
  return (
    <Result query={query} what={signal} height={700}>
      {(detail) =>
        detail.distinct <= 1 ? (
          <Empty title={`${signal} never changes`}>
            {detail.measurements[0]
              ? `Every part with a value reads ${reading(detail.measurements[0].value)}, so there is nothing to compare.`
              : "No part has a value for it."}
          </Empty>
        ) : (
          <Loaded
            key={signal}
            detail={detail}
            periods={periods}
            threshold={threshold}
            lasted={lasted}
          />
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
}: Omit<Props, "signal"> & { detail: Detail }) {
  const { signal, measurements, periods: spread } = detail;
  const [every, setEvery] = useState(false);
  const values = useMemo(() => measurements.map((m) => m.value), [measurements]);
  const usual = useMemo(() => rangeOf(values, false), [values]);
  const range = useMemo(() => (every ? rangeOf(values, true) : usual), [values, every, usual]);
  const overTime = useMemo(
    () => timeOption(measurements, periods, spread, range),
    [measurements, periods, spread, range],
  );
  const bins = useMemo(() => shareByBin(measurements, range), [measurements, range]);
  const shares = useMemo(() => spreadOption(bins), [bins]);
  const drift = useMemo(() => driftOption(spread, threshold), [spread, threshold]);

  const compared = spread.filter((s) => s.shift_index !== null);
  const shifted = compared.filter((s) => s.shifted).length;
  const failed = measurements.filter((m) => m.failed).length;
  const link = sentence(describeLink(detail));

  return (
    <>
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
        <Fact term="Measured on">
          {count(measurements.length)} parts. {percent(detail.missing)} have no value
        </Fact>
      </dl>
      {lasted && detail.linked && <p className="mb-6 max-w-prose text-sm">{linksLasted(lasted)}</p>}

      <Chart
        title="Every part over time"
        summary={`${signal} for ${count(measurements.length)} parts, of which ${count(failed)} failed. ${link}.`}
        height={320}
        option={overTime}
        dense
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

      <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-2">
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
                head={["Period", "Shift index", "Result"]}
                rows={compared.map((s) => [
                  periodName(s.period),
                  fixed(s.shift_index ?? 0, 2),
                  s.shifted ? "Shifted" : "Did not shift",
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
    </ul>
  );
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const probability = (p: number) => (p < 0.001 ? "below 0.001" : fixed(p, 3));
const optional = (value: number | null) => (value === null ? "none" : reading(value));
