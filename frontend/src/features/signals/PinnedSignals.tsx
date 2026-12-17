import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { PeriodRate, SignalDetail } from "../../api/client";
import { signalDetailOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { count, periodName, reading } from "../../lib/format";
import { Button } from "../../ui/Button";
import { Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import type { SignalsSearch } from "../search";
import { rangeOf, timeOption } from "./options";

interface Props {
  pins: readonly string[];
  periods: readonly PeriodRate[];
  axis: "time" | "order";
  set: (change: Partial<SignalsSearch>) => void;
}

/** Up to four signals on one time axis. No correlation is printed: four lines are too few to
 * judge one, and the eye already finds more than is there. */
export function PinnedSignals({ pins, periods, axis, set }: Props) {
  return (
    <Section title="Pinned signals">
      <p className="mb-5 max-w-prose text-sm text-muted">
        They share one time axis. Signals that seem to move together here may only share the
        calendar.
      </p>
      <ul className="space-y-6">
        {pins.map((signal) => (
          <li key={signal}>
            <Pinned signal={signal} periods={periods} axis={axis} />
            <Button
              className="mt-1 print:hidden"
              aria-label={`Unpin ${signal}`}
              onClick={() => {
                set({ pins: pins.filter((pin) => pin !== signal) });
              }}
            >
              Unpin
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Pinned({ signal, periods, axis }: Omit<Props, "pins" | "set"> & { signal: string }) {
  const query = useQuery(signalDetailOptions({ path: { signal } }));
  return (
    <Result query={query} what={signal} height={180}>
      {(detail) => <Small detail={detail} periods={periods} axis={axis} />}
    </Result>
  );
}

function Small({ detail, periods, axis }: Omit<Props, "pins" | "set"> & { detail: SignalDetail }) {
  const { measurements, periods: spread, signal } = detail;
  const option = useMemo(() => {
    const range = rangeOf(
      measurements.map((m) => m.value),
      false,
    );
    return timeOption(measurements, periods, spread, range, axis);
  }, [measurements, periods, spread, axis]);
  return (
    <Chart
      title={signal}
      summary={`${signal} for ${count(measurements.length)} parts.`}
      height={150}
      option={option}
      dense
      together="pinned"
      table={
        <SimpleTable
          head={["Period", "Median"]}
          rows={spread.map((s) => [
            periodName(s.period),
            s.median === null ? "none" : reading(s.median),
          ])}
        />
      }
    />
  );
}
