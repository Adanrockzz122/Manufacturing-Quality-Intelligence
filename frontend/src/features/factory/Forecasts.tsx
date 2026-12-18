import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";

import type { Register } from "../../api/client";
import {
  forecastsOptions,
  forecastsQueryKey,
  sealForecastMutation,
  settleMutation,
} from "../../api/client/@tanstack/react-query.gen";
import { fixed, percent } from "../../lib/format";
import { Button } from "../../ui/Button";
import { RangeField } from "../../ui/filters";
import { PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";

const FIELD =
  "mt-1 block h-8 w-full max-w-prose rounded-sm border border-control bg-surface px-2 text-sm text-ink";

export function Forecasts() {
  const query = useQuery(forecastsOptions());
  return (
    <>
      <PageHeader title="Sealed forecasts">
        Write a forecast down before its outcome exists. Each one is sealed with the one before it,
        so none can be changed or slipped in later. As outcomes arrive, the evidence for the
        forecasts grows or shrinks, and can be read at any time.
      </PageHeader>
      <Seal />
      <Section title="Register">
        <Result query={query} what="the register" height={300}>
          {(register) => <Listed register={register} />}
        </Result>
      </Section>
    </>
  );
}

function Seal() {
  const id = useId();
  const queries = useQueryClient();
  const [about, setAbout] = useState("");
  const [statement, setStatement] = useState("");
  const [settles, setSettles] = useState("");
  const [probability, setProbability] = useState(0.5);
  const [baseline, setBaseline] = useState(0.5);
  const seal = useMutation({
    ...sealForecastMutation(),
    onSuccess: () => {
      setStatement("");
      void queries.invalidateQueries({ queryKey: forecastsQueryKey() });
    },
  });
  const fields = [
    ["about", "About", about, setAbout],
    ["statement", "What will happen", statement, setStatement],
    ["settles", "When it will be known", settles, setSettles],
  ] as const;
  return (
    <Section title="Seal a forecast">
      <div className="space-y-3">
        {fields.map(([key, label, value, set]) => (
          <label key={key} htmlFor={`${id}-${key}`} className="block text-xs text-muted">
            {label}
            <input
              id={`${id}-${key}`}
              value={value}
              maxLength={key === "statement" ? 500 : 200}
              onChange={(event) => {
                set(event.target.value);
              }}
              className={FIELD}
            />
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-8 gap-y-4">
        <RangeField
          label="Chance it happens"
          min={0.01}
          max={0.99}
          step={0.01}
          value={probability}
          onChange={setProbability}
          format={percent}
        />
        <RangeField
          label="Chance without this forecast"
          min={0.01}
          max={0.99}
          step={0.01}
          value={baseline}
          onChange={setBaseline}
          format={percent}
        />
      </div>
      <Button
        className="mt-4"
        look="primary"
        disabled={!about.trim() || !statement.trim() || !settles.trim() || seal.isPending}
        onClick={() => {
          seal.mutate({ body: { about, statement, probability, baseline, settles_by: settles } });
        }}
      >
        Seal it
      </Button>
      <p role="alert" className="mt-2 text-sm font-medium">
        {seal.isError && problemIn(seal.error)}
      </p>
      <p className="mt-2 max-w-prose text-sm text-muted">
        Nothing on SECOM is forecast here: its outcomes are already known, so a forecast would be
        theatre. The seal proves the order only to someone who also holds the hashes, so copy them
        somewhere else.
      </p>
    </Section>
  );
}

function Listed({ register }: { register: Register }) {
  const queries = useQueryClient();
  const settle = useMutation({
    ...settleMutation(),
    onSuccess: (next) => {
      queries.setQueryData(forecastsQueryKey(), next);
    },
  });
  if (register.forecasts.length === 0)
    return <Empty title="No forecast yet">Seal one above.</Empty>;
  return (
    <>
      <p className="mb-2 text-md" role="status">
        <strong>{register.verdict}</strong> Evidence {fixed(register.evidence, 2)}; acting needs{" "}
        {fixed(register.act_at, 0)}.
      </p>
      <p className="mb-4 text-sm">
        {register.intact
          ? "Every seal matches: no forecast has been changed."
          : `The seal of forecast ${(register.broken_at ?? 0) + 1} does not match: it was changed after it was sealed.`}
      </p>
      <SimpleTable
        head={["", "About", "Forecast", "Chance", "Baseline", "Outcome", "Evidence after", "Seal"]}
        rows={register.forecasts.map((f) => [
          String(f.id),
          f.about,
          f.statement,
          percent(f.probability),
          percent(f.baseline),
          f.happened === null ? (
            <span key="settle" className="flex gap-2">
              <Button
                aria-label={`Forecast ${f.id} happened`}
                onClick={() => {
                  settle.mutate({ path: { forecast_id: f.id }, body: { happened: true } });
                }}
              >
                Happened
              </Button>
              <Button
                aria-label={`Forecast ${f.id} did not happen`}
                onClick={() => {
                  settle.mutate({ path: { forecast_id: f.id }, body: { happened: false } });
                }}
              >
                Did not
              </Button>
            </span>
          ) : f.happened ? (
            "Happened"
          ) : (
            "Did not happen"
          ),
          f.evidence === null ? "" : fixed(f.evidence, 2),
          <code key="hash" className="text-xs">
            {f.hash.slice(0, 12)}
          </code>,
        ])}
        save={{ title: "Sealed forecasts", summary: register.verdict }}
      />
      <p role="alert" className="mt-2 text-sm font-medium">
        {settle.isError && problemIn(settle.error)}
      </p>
      <p className="mt-3 max-w-prose text-sm text-muted">
        The evidence multiplies, forecast by forecast, how much likelier each outcome was under the
        forecast than under the baseline. If the forecasts are no better than the baseline, the
        chance that it ever reaches {fixed(register.act_at, 0)} is at most 5%, however often it is
        read.
      </p>
    </>
  );
}
