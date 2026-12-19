import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";

import type { Lesson as LessonData } from "../../api/client";
import { foolYourselfOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { barOption } from "../../charts/lines";
import { count, fixed } from "../../lib/format";
import { Button } from "../../ui/Button";
import { NotReal } from "../../ui/labels";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import type { LessonSearch } from "./search";

const route = getRouteApi("/lesson");

/** Everything here is random numbers, so the label sits inside every box that can be copied. */
export function Lesson() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<LessonSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const query = useQuery({
    ...foolYourselfOptions({ query: { seed: search.draw } }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Fool yourself" badge={<NotReal kind="Synthetic" />}>
        Make three classic mistakes on random numbers, where there is nothing to find. Then add the
        safeguards one at a time.
      </PageHeader>
      <div className="mb-8">
        <Button
          onClick={() => {
            set({ draw: search.draw + 1, step: 1 });
          }}
        >
          Draw new random numbers
        </Button>
        <span className="ml-3 text-sm text-muted" role="status">
          Draw {search.draw + 1}
        </span>
      </div>
      <Result query={query} what="the random numbers" height={[1200, 1420]}>
        {(data) => <Loaded data={data} step={search.step} set={set} />}
      </Result>
    </>
  );
}

function Box({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-3xl border border-dashed border-ink p-5">
      <p className="mb-3">
        <NotReal kind="Synthetic" />
      </p>
      {children}
    </div>
  );
}

const STEPS = [
  {
    title: "Search, and keep what looks significant",
    why: "Each signal is tested at the usual 5%. One in twenty passes by luck alone, and some drift over time, as failures do.",
  },
  {
    title: "Allow for the number of tries",
    why: "The adjusted p-value removes most lucky finds. What is left is not luck, but it is not about failure either.",
  },
  {
    title: "Compare only parts made around the same time",
    why: "Failures were more common early, and drifting signals were higher or lower early. Within a period, that advantage is gone.",
  },
  {
    title: "Look at the best find in later parts",
    why: "The last safeguard needs no statistics: does it happen again?",
  },
];

function Loaded({
  data,
  step,
  set,
}: {
  data: LessonData;
  step: number;
  set: (change: Partial<LessonSearch>) => void;
}) {
  const at = STEPS[step - 1];
  const found = data.searching[Math.min(step, 3) - 1];
  const peeked = useMemo(
    () =>
      barOption(
        data.peeked.map((value, i) => ({
          name: `Model ${i + 1}`,
          value: value - 0.5,
          strong: i === 0,
        })),
        (v) => `AUC ${fixed(v + 0.5, 3)}`,
      ),
    [data],
  );
  const best = data.peeked[0] ?? 0.5;
  return (
    <>
      <Section title="1. Search hundreds of signals">
        <Box>
          <p className="text-sm text-muted">
            Step {step} of {STEPS.length}: {at?.title}
          </p>
          {step < 4 && found ? (
            <p className="mt-2" role="status">
              <span className="text-xl font-semibold tabular-nums">{count(found.found)}</span>{" "}
              <span>
                of {count(found.of)} signals are &ldquo;linked to failure&rdquo;
                {found.found > 0 ? ". None of them really is." : "."}
              </span>
            </p>
          ) : (
            <p className="mt-2" role="status">
              The best find, {data.later.signal}, had an AUC of{" "}
              <span className="text-lg font-semibold tabular-nums">
                {fixed(data.later.before, 3)}
              </span>{" "}
              in earlier parts. In later ones it has{" "}
              <span className="text-lg font-semibold tabular-nums">
                {fixed(data.later.after, 3)}
              </span>
              , where 0.5 is nothing.
            </p>
          )}
          <p className="mt-2 max-w-prose text-sm text-muted">{at?.why}</p>
          <div className="mt-4 flex gap-2">
            <Button
              disabled={step === 1}
              onClick={() => {
                set({ step: step - 1 });
              }}
            >
              Remove a safeguard
            </Button>
            <Button
              look="primary"
              disabled={step === STEPS.length}
              onClick={() => {
                set({ step: step + 1 });
              }}
            >
              Add a safeguard
            </Button>
          </div>
        </Box>
        <p className="mt-3 max-w-prose text-sm text-muted">
          This project met the second and fourth of these for real. See the claims under Evidence
          that did not hold.
        </p>
      </Section>

      <Section title="2. Choose the signals, then test the model">
        <Box>
          <dl className="grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted">Signals chosen on all parts, then tested</dt>
              <dd className="text-xl font-semibold tabular-nums">
                AUC {fixed(data.chosen_outside, 2)}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Signals chosen inside each training part</dt>
              <dd className="text-xl font-semibold tabular-nums">
                AUC {fixed(data.chosen_inside, 2)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 max-w-prose text-sm text-muted">
            The same random numbers and the same model. The first version looks excellent because
            the parts it is tested on helped to choose the signals.
          </p>
        </Box>
      </Section>

      <Section title="3. Look at the final test more than once">
        <Box>
          <p className="mb-4 max-w-prose">
            {count(data.peeked.length)} models that only guess, each scored on one final test with
            24 failures, like SECOM&apos;s. The first one tried got {fixed(data.first_look, 3)}.
            Report the best, and you can claim <strong>{fixed(best, 3)}</strong>.
          </p>
          <Chart
            title="Distance from chance, best first (random models)"
            summary={`The best of ${data.peeked.length} useless models has an AUC of ${fixed(best, 3)}.`}
            height={200}
            option={peeked}
            table={
              <SimpleTable
                head={["Model", "AUC"]}
                rows={data.peeked.map((v, i) => [count(i + 1), fixed(v, 3)])}
              />
            }
          />
          <p className="mt-3 max-w-prose text-sm text-muted">
            That is why this project scored its final test once, and why its code refuses a second
            run.
          </p>
        </Box>
      </Section>
    </>
  );
}
