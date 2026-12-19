import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";

import { challenge, type Verdict } from "../../api/client";
import { driftOptions } from "../../api/client/@tanstack/react-query.gen";
import { count, day, periodName } from "../../lib/format";
import { ChoiceField, SelectField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SaveMenu } from "../../ui/SaveMenu";
import { SignalField } from "../../ui/SignalField";
import type { ChallengeSearch } from "./search";

const route = getRouteApi("/challenge");

/** How many claims were tried since the page loaded. Trying many is itself a search. */
const tried = new Set<string>();

export function Challenge() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<ChallengeSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const periods = useQuery(driftOptions()).data?.periods ?? [];
  const { signal, claim, period } = search;
  const body = { signal, claim, period: claim === "shifted" ? period - 1 : null };
  const query = useQuery({
    queryKey: ["challenge", body],
    queryFn: async ({ signal: stop }) => {
      const { data } = await challenge({ body, signal: stop, throwOnError: true });
      tried.add(JSON.stringify(body));
      return data;
    },
    placeholderData: keepPreviousData,
    retry: false,
  });
  return (
    <>
      <PageHeader title="Challenge a claim">
        Most false findings fail a few plain questions that nobody asked. Name a claim, and it is
        asked all of them.
      </PageHeader>
      <Section title="The claim">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <SignalField
            value={signal}
            onChange={(next) => {
              set({ signal: next });
            }}
          />
          <ChoiceField
            label="Claim"
            value={claim}
            onChange={(next) => {
              set({ claim: next });
            }}
            options={[
              { value: "differs", label: "reads differently in failed parts" },
              { value: "shifted", label: "shifted in a period" },
            ]}
          />
          {claim === "shifted" && (
            <SelectField
              label="Period"
              value={String(period)}
              onChange={(next) => {
                set({ period: Number(next) });
              }}
              options={periods
                .filter((p) => p.period > 0)
                .map((p) => ({
                  value: String(p.period + 1),
                  label: `${periodName(p.period)}, from ${day(p.start)}`,
                }))}
            />
          )}
        </div>
      </Section>
      <Result query={query} what="the answers" height={[970, 1230]}>
        {(verdict) => <Answers verdict={verdict} signal={signal} waiting={query.isFetching} />}
      </Result>
    </>
  );
}

const READINGS = {
  holds: { name: "Holds", look: "border-control text-muted" },
  fails: { name: "Fails", look: "border-ink bg-ink text-bg" },
  unclear: { name: "Cannot tell", look: "border-dashed border-ink" },
};

function Answers({
  verdict,
  signal,
  waiting,
}: {
  verdict: Verdict;
  signal: string;
  waiting: boolean;
}) {
  return (
    <div aria-busy={waiting} className={waiting ? "opacity-60" : ""}>
      <Section title="Verdict">
        <div className="max-w-prose border-l-2 border-ink pl-4">
          <p className="text-sm text-muted">{verdict.claim}</p>
          <p className="mt-1 text-md font-medium" role="status">
            {verdict.verdict}
          </p>
        </div>
        <div className="mt-3">
          <SaveMenu
            title={verdict.claim}
            summary={`${verdict.verdict} ${verdict.answers.map((a) => `${a.question} ${READINGS[a.reading].name}. ${a.answer}`).join(" ")}`}
          />
        </div>
      </Section>
      <Section title="What it was asked">
        <ol className="max-w-3xl">
          {verdict.answers.map((a) => (
            <li
              key={a.question}
              className="grid gap-x-6 gap-y-1 border-t border-line py-4 sm:grid-cols-[7rem_1fr]"
            >
              <span>
                <span
                  className={`rounded-xs border px-1.5 text-xs font-medium ${READINGS[a.reading].look}`}
                >
                  {READINGS[a.reading].name}
                </span>
              </span>
              <div>
                <p className="font-medium">{a.question}</p>
                <p className="mt-1 text-sm text-muted">{a.answer}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-5 max-w-prose space-y-2 text-sm text-muted">
          <p>
            You have challenged {count(Math.max(1, tried.size))}{" "}
            {tried.size > 1 ? "claims" : "claim"} since opening the product. Trying many until one
            survives is a search, and then the survivor proves little.
          </p>
          <p>
            Surviving every question does not make anything a cause. On random data with no link,
            none of 240 such claims survived.
          </p>
          <p>
            <Link to="/signals" search={{ signal }} hash="signal" className={LINK}>
              See everything about {signal}
            </Link>
          </p>
        </div>
      </Section>
    </div>
  );
}
