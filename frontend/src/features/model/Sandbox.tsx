import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import type { PartDetail, Range, ScoreResponse } from "../../api/client";
import { score as scorePart } from "../../api/client";
import {
  modelOptions,
  partDetailOptions,
  partsOptions,
  rangesOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { fixed, percent, reading } from "../../lib/format";
import { Button } from "../../ui/Button";
import { PartField } from "../../ui/PartField";
import { HoldoutResult } from "../../ui/HoldoutResult";
import { Experimental } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { RangeField } from "../../ui/filters";
import { Empty, Loading } from "../../ui/states";

const route = getRouteApi("/sandbox");
/** At most this many signals can be moved at once, so that a change can still be followed. */
const MOVABLE = 6;

export function Sandbox() {
  const model = useQuery(modelOptions());
  const { part } = route.useSearch();
  const ranked = useQuery({
    ...partsOptions({ query: { scored_by: "holdout", limit: 1 } }),
    enabled: part === undefined,
  });
  const navigate = route.useNavigate();
  return (
    <>
      <PageHeader title="Score sandbox" badge={<Experimental />}>
        Change a part&apos;s readings and watch the risk score respond. It shows what the model
        reacts to, which is not a rule about the process: a reading moved here was never made.
      </PageHeader>
      <Result query={model} what="the model's result" height={[98, 158]}>
        {(data) => <HoldoutResult caution={data.caution} />}
      </Result>
      <Section title="Start from a part">
        <PartField
          label="Part"
          value={part}
          onChange={(next) => {
            void navigate({ search: { part: next }, replace: true });
          }}
        />
        {part === undefined && (
          <div className="mt-6">
            <Empty
              title="No part chosen"
              action={
                ranked.data?.items[0] && {
                  label: `Take part ${ranked.data.items[0].part_id}`,
                  run: () => {
                    void navigate({
                      search: { part: ranked.data.items[0]?.part_id },
                      replace: true,
                    });
                  },
                }
              }
            >
              Type the number of a part, or start with the one the model ranks first.
            </Empty>
          </div>
        )}
      </Section>
      {part !== undefined && <Loaded key={part} part={part} />}
    </>
  );
}

function Loaded({ part }: { part: number }) {
  const query = useQuery(partDetailOptions({ path: { part_id: part } }));
  return (
    <Result query={query} what={`part ${part}`} height={[1335, 1420]}>
      {(detail) => <Bench detail={detail} />}
    </Result>
  );
}

function Bench({ detail }: { detail: PartDetail }) {
  const original = useMemo(
    () => Object.fromEntries(detail.fingerprint.map((d) => [d.signal, d.value ?? null])),
    [detail],
  );
  // The model's own reasons are the first signals offered; the user can pick others.
  const [chosen, setChosen] = useState<readonly string[]>(() =>
    detail.reasons.slice(0, MOVABLE).map((r) => r.signal),
  );
  const [moved, setMoved] = useState<Record<string, number>>({});
  const ranges = useQuery({
    ...rangesOptions({ query: { signals: chosen.join(",") } }),
    // Adding or removing one signal leaves the other sliders where they are.
    placeholderData: keepPreviousData,
  });
  const signals = useMemo(() => ({ ...original, ...moved }), [original, moved]);
  const scored = useQuery({
    queryKey: ["sandbox", detail.part_id, moved],
    queryFn: async ({ signal }) =>
      (await scorePart({ body: { signals }, signal, throwOnError: true })).data,
    placeholderData: keepPreviousData,
  });
  const first = useQuery({
    queryKey: ["sandbox", detail.part_id, {}],
    queryFn: async ({ signal }) =>
      (await scorePart({ body: { signals: original }, signal, throwOnError: true })).data,
  });
  const byName = new Map((ranges.data ?? []).map((r) => [r.signal, r]));
  const others = detail.fingerprint
    .filter((d) => d.value !== null && !chosen.includes(d.signal))
    .map((d) => d.signal);
  return (
    <>
      <Section title={`Part ${detail.part_id}`}>
        <p className="mb-4 max-w-prose text-sm text-muted">
          Each reading can move within the range where 98% of all readings of that signal lie, so
          that nothing is tried that the process never produced on its own. Moving one reading alone
          may still make a part that never existed, because signals move together.{" "}
          <Link to="/queue/$partId" params={{ partId: detail.part_id }} className={LINK}>
            The part as it was
          </Link>
        </p>
        <ul className="max-w-3xl space-y-5">
          {chosen.map((name) => (
            <Slider
              key={name}
              name={name}
              original={original[name] ?? null}
              value={moved[name] ?? original[name] ?? null}
              range={byName.get(name)}
              waiting={ranges.isPending || ranges.isPlaceholderData}
              onChange={(value) => {
                setMoved({ ...moved, [name]: value });
              }}
              onRemove={() => {
                setChosen(chosen.filter((c) => c !== name));
                setMoved(Object.fromEntries(Object.entries(moved).filter(([k]) => k !== name)));
              }}
            />
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-end gap-3">
          {chosen.length < MOVABLE && others.length > 0 && (
            <label className="text-xs text-muted">
              Add a signal
              <select
                value=""
                onChange={(event) => {
                  if (event.target.value) setChosen([...chosen, event.target.value]);
                }}
                className="mt-1 block h-control rounded-sm border border-control bg-surface px-2 text-sm text-ink"
              >
                <option value="">Choose</option>
                {others.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button
            needs={Object.keys(moved).length === 0 && "Every reading is as it was measured."}
            onClick={() => {
              setMoved({});
            }}
          >
            Put every reading back
          </Button>
        </div>
      </Section>
      <Section title="Score">
        <Result query={scored} what="the score" height={[480, 520]}>
          {(now) => <Outcome now={now} before={first.data} />}
        </Result>
      </Section>
    </>
  );
}

function Slider({
  name,
  original,
  value,
  range,
  waiting,
  onChange,
  onRemove,
}: {
  name: string;
  original: number | null;
  value: number | null;
  range: Range | undefined;
  waiting: boolean;
  onChange: (value: number) => void;
  onRemove: () => void;
}) {
  if (!range && waiting)
    return (
      <li>
        <Loading label={`Loading the range of ${name}`} height={72} />
      </li>
    );
  if (!range) {
    return (
      <li className="text-sm">
        {name}: {original === null ? "no reading" : reading(original)}. This signal barely varies,
        so it cannot be moved.
      </li>
    );
  }
  const step = (range.high - range.low) / 200 || 1;
  return (
    <li className="flex items-center gap-x-4">
      <div className="min-w-0 flex-1">
        <RangeField
          wide
          label={name}
          min={range.low}
          max={range.high}
          step={step}
          value={value ?? (range.low + range.high) / 2}
          onChange={onChange}
          format={(v) =>
            value === null
              ? "no reading"
              : `${reading(v)}${original !== null && value !== original ? `, was ${reading(original)}` : ""}`
          }
          ends={[reading(range.low), reading(range.high)]}
        />
      </div>
      <Button look="plain" aria-label={`Remove ${name}`} onClick={onRemove}>
        Remove
      </Button>
    </li>
  );
}

function Outcome({ now, before }: { now: ScoreResponse; before: ScoreResponse | undefined }) {
  const change = before ? now.risk - before.risk : 0;
  return (
    <>
      <p className="text-md" role="status">
        Risk score <strong className="tabular-nums">{percent(now.risk)}</strong>
        {before && Math.abs(change) >= 0.0005 && (
          <span className="text-muted">
            {" "}
            ({change > 0 ? "up" : "down"} {fixed(Math.abs(change) * 100, 1)} points from{" "}
            {percent(before.risk)})
          </span>
        )}
      </p>
      <p className="mt-1 text-sm text-muted">
        {now.missing_signals} signals have no reading, and are filled in the way the model was
        trained to fill them.
      </p>
      <div className="mt-4">
        <SimpleTable
          head={["Reason", "Signal", `Pushes the score (${now.reasons_scale})`]}
          rows={now.reasons.map((r) => [
            String(r.position),
            r.signal,
            `${r.contribution > 0 ? "up" : "down"} ${fixed(Math.abs(r.contribution), 3)}`,
          ])}
        />
      </div>
      <p className="mt-3 max-w-prose text-sm text-muted">
        The reasons say what moved this model&apos;s score, not what makes a part fail. A different
        fit of the same model would give different reasons.
      </p>
    </>
  );
}
