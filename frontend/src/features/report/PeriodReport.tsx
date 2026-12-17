import { useQueries } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";

import type { Families, Overview, PeriodShifts } from "../../api/client";
import {
  overviewOptions,
  periodShiftsOptions,
  signalFamiliesOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { useEvidence } from "../../app/evidence";
import { count, fixed, percent, periodName, span } from "../../lib/format";
import { Button } from "../../ui/Button";
import { LINK } from "../../ui/link";
import { PageHeader } from "../../ui/page";
import { problemIn } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty, Failed, Loading } from "../../ui/states";
import { KIND_NAMES, shiftKind, shiftsExpected } from "../words";

const route = getRouteApi("/report/$period");

/** One period on one sheet of paper. The limits are in the text, because paper travels alone. */
export function PeriodReport() {
  const { period } = route.useParams();
  const results = useQueries({
    queries: [
      overviewOptions(),
      periodShiftsOptions({ path: { period: period - 1 } }),
      signalFamiliesOptions(),
    ],
  });
  const [overview, shifts, families] = results;
  const failed = results.find((query) => query.isError);
  if (failed) return <Failed title="Could not make the report">{problemIn(failed.error)}</Failed>;
  if (!overview.isSuccess || !shifts.isSuccess || !families.isSuccess)
    return <Loading label="Loading the report" height={700} />;
  return <Sheet overview={overview.data} shifts={shifts.data} families={families.data} />;
}

function Sheet({
  overview,
  shifts,
  families,
}: {
  overview: Overview;
  shifts: PeriodShifts;
  families: Families;
}) {
  const { source, credit } = useEvidence();
  const period = overview.periods.find((p) => p.period === shifts.period);
  if (!period) return <Empty title="There is no such period">Choose one from the overview.</Empty>;
  const moved = shifts.signals.filter((s) => s.shifted);
  const compared = shifts.signals.filter((s) => s.shift_index !== null).length;
  const names = new Set(moved.map((s) => s.signal));
  const groups = families.families.filter((f) => f.signals.some((s) => names.has(s))).length;
  const kinds = (["readings", "measuring", "both", "unclear"] as const).map(
    (kind) => [kind, moved.filter((s) => shiftKind(s) === kind).length] as const,
  );
  return (
    <article className="max-w-3xl">
      <p className="mb-6 flex items-center gap-4 text-sm print:hidden">
        <Link to="/overview" search={{ period: period.period + 1 }} className={LINK}>
          Back to the overview
        </Link>
        <Button
          look="primary"
          onClick={() => {
            window.print();
          }}
        >
          Print
        </Button>
      </p>
      <PageHeader title={`${periodName(period.period)} report`}>
        {span(period.start, period.end)} {period.end.slice(0, 4)}
      </PageHeader>
      <dl className="mb-6 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
        <Fact term="Parts tested">{count(period.parts)}</Fact>
        <Fact term="Failed">{count(period.failures)}</Fact>
        <Fact term="Failure rate" note={`${percent(period.low)} to ${percent(period.high)}`}>
          {percent(period.rate)}
        </Fact>
        <Fact term="Signals shifted" note={`of ${count(compared)} compared`}>
          {count(moved.length)}
        </Fact>
      </dl>
      {period.period === 0 ? (
        <p>Nothing came before this period, so no signal can be compared.</p>
      ) : (
        <>
          <p className="max-w-prose">
            The {count(moved.length)} shifted signals belong to {count(groups)} families of signals
            that move together, so they are fewer separate changes than they seem.{" "}
            {shifts.expected && shiftsExpected(moved.length, shifts.expected)}
          </p>
          <h2 className="mt-6 mb-2 text-md font-semibold">What changed</h2>
          <SimpleTable
            head={["Kind of change", "Signals", "Meaning"]}
            rows={kinds.map(([kind, n]) => [KIND_NAMES[kind], count(n), MEANING[kind]])}
            save={{ title: "What changed", summary: `${count(moved.length)} signals shifted.` }}
          />
          <h2 className="mt-6 mb-2 text-md font-semibold">Largest shifts</h2>
          <SimpleTable
            head={["Signal", "Shift index", "Change in", "Not measured before", "Now"]}
            rows={moved
              .toSorted((a, b) => (b.shift_index ?? 0) - (a.shift_index ?? 0))
              .slice(0, 10)
              .map((s) => [
                <span key="signal" className="font-mono">
                  {s.signal}
                </span>,
                fixed(s.shift_index ?? 0, 2),
                KIND_NAMES[shiftKind(s)],
                s.missing_before === null ? "" : percent(s.missing_before),
                percent(s.missing),
              ])}
            save={{ title: "Largest shifts", summary: `${count(moved.length)} signals shifted.` }}
          />
        </>
      )}
      <h2 className="mt-6 mb-2 text-md font-semibold">Limits</h2>
      <ul className="max-w-prose list-disc space-y-1 pl-5 text-sm">
        <li>A shift is not a fault, and no shift here is known to cause failures.</li>
        <li>Signals are anonymous. Their names are column positions.</li>
        <li>Each period is compared with all the parts tested before it.</li>
        <li>This is semiconductor data from one line in 2008. It is not aerospace data.</li>
      </ul>
      <p className="mt-6 border-t border-line pt-3 text-xs text-muted">
        {source} {credit}
      </p>
    </article>
  );
}

const MEANING = {
  readings: "The values moved",
  measuring: "Measured more or less often than before",
  both: "The values moved, and so did how often it was measured",
  unclear: "Only the two together pass the limit",
};

function Fact({ term, note, children }: { term: string; note?: string; children: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{term}</dt>
      <dd>
        <span className="text-lg font-semibold tabular-nums">{children}</span>
        {note && <span className="block text-xs text-muted">{note}</span>}
      </dd>
    </div>
  );
}
