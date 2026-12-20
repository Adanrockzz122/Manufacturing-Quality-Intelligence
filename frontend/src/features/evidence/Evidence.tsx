import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";

import { DEMO } from "../../demo/demo";
import type { Claim, Reproduction } from "../../api/client";
import {
  ledgerOptions,
  reproduceMutation,
  reproductionsOptions,
  reproductionsQueryKey,
} from "../../api/client/@tanstack/react-query.gen";
import { count } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ChoiceField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { Problem } from "../../ui/Problem";

const route = getRouteApi("/evidence");
const REPOSITORY = "https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence";

const STATUS: Record<Claim["status"], { name: string; meaning: string }> = {
  held: { name: "Held", meaning: "The test could have failed it, and did not" },
  failed: { name: "Did not hold", meaning: "The test went against it" },
  unclear: { name: "Not settled", meaning: "The data cannot tell either way" },
  explored: { name: "Noticed", meaning: "Found by looking, with nothing fixed beforehand" },
};

export function Evidence() {
  const query = useQuery(ledgerOptions());
  return (
    <>
      <PageHeader title="Claims">
        Every claim this project made, how it was tested, and whether it held. The ones that failed
        stay in the list.
      </PageHeader>
      <Result query={query} what="the ledger" height={[2030, 2930]}>
        {({ claims }) => <Claims claims={claims} />}
      </Result>
      <Reproductions />
    </>
  );
}

function Claims({ claims }: { claims: readonly Claim[] }) {
  const { status } = route.useSearch();
  const navigate = route.useNavigate();
  const shown = claims.filter((c) => !status || c.status === status);
  const tally = (["held", "failed", "unclear", "explored"] as const).map(
    (s) => `${count(claims.filter((c) => c.status === s).length)} ${STATUS[s].name.toLowerCase()}`,
  );
  return (
    <Section title="Claims">
      <p className="mb-4 max-w-prose">
        {count(claims.length)} claims: {tally.join(", ")}.
      </p>
      <div className="mb-6">
        <ChoiceField
          label="Show"
          value={status ?? "all"}
          onChange={(next) =>
            void navigate({
              search: { status: next === "all" ? undefined : next },
              replace: true,
              resetScroll: false,
            })
          }
          options={[
            { value: "all", label: "All" },
            { value: "held", label: STATUS.held.name },
            { value: "failed", label: STATUS.failed.name },
            { value: "unclear", label: STATUS.unclear.name },
            { value: "explored", label: STATUS.explored.name },
          ]}
        />
      </div>
      <ul className="max-w-3xl">
        {shown.map((claim) => (
          <li key={claim.id} className="border-t border-line py-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h3 className="font-medium">{claim.claim}</h3>
              <StatusMark status={claim.status} />
            </div>
            <p className="mt-2">{claim.result}</p>
            <dl className="mt-2 space-y-1 text-sm text-muted">
              <div>
                <dt className="inline font-medium text-ink">Test: </dt>
                <dd className="inline">{claim.test}.</dd>
              </div>
              <div>
                <dt className="inline font-medium text-ink">What followed: </dt>
                <dd className="inline">{claim.consequence}.</dd>
              </div>
              <div>
                <dt className="inline font-medium text-ink">Plan: </dt>
                <dd className="inline">
                  {claim.planned ? (
                    <>
                      committed before the test was run, at{" "}
                      <a
                        href={`${REPOSITORY}/commit/${claim.planned}`}
                        className={`font-mono ${LINK}`}
                      >
                        {claim.planned}
                      </a>
                    </>
                  ) : (
                    "not committed beforehand"
                  )}
                  .{" "}
                  {claim.record && (
                    <a href={`${REPOSITORY}/blob/main/${claim.record}`} className={LINK}>
                      Record
                    </a>
                  )}{" "}
                  <Link to={claim.screen} className={LINK}>
                    Where it shows
                  </Link>
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-1 text-sm text-muted">
        {Object.values(STATUS).map(({ name, meaning }) => (
          <div key={name}>
            <dt className="inline font-medium">{name}: </dt>
            <dd className="inline">{meaning}.</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/** Words and shape, not colour: a colour here would read as good or bad. */
function StatusMark({ status }: { status: Claim["status"] }) {
  const look = {
    held: "bg-ink text-bg border-ink",
    failed: "border-ink line-through decoration-1",
    unclear: "border-control text-muted",
    explored: "border-dashed border-control text-muted",
  }[status];
  return (
    <span className={`rounded-xs border px-1.5 text-xs font-medium whitespace-nowrap ${look}`}>
      {STATUS[status].name}
    </span>
  );
}

const STATES: Record<Reproduction["state"], string> = {
  idle: "Not tried since the product started",
  waiting: "Waiting",
  running: "Running",
  matches: "Matches",
  differs: "Differs",
  failed: "Could not be done",
};

function Reproductions() {
  const queries = useQueryClient();
  const query = useQuery({
    ...reproductionsOptions(),
    refetchInterval: ({ state }) =>
      state.data?.some((r) => r.state === "running" || r.state === "waiting") ? 3000 : false,
  });
  const start = useMutation({
    ...reproduceMutation(),
    onSuccess: () => queries.invalidateQueries({ queryKey: reproductionsQueryKey() }),
  });
  return (
    <Section title="Work it out again, here">
      <p className="mb-5 max-w-prose text-sm text-muted">
        Each of these starts from the parts and compares what comes out with the stored record.{" "}
        {DEMO
          ? "They take a whole computer several minutes, so this demo only lists them."
          : "They run one at a time on this computer."}{" "}
        The final test is not among them: it is scored once.
      </p>
      <Result query={query} what="the list" height={[310, 470]}>
        {(rows) => (
          <ul className="max-w-3xl">
            {rows.map((row) => (
              <li
                key={row.name}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line py-3"
              >
                <div className="max-w-prose">
                  <p className="font-medium">{row.title}</p>
                  <p className="text-sm text-muted">{row.about}</p>
                </div>
                {!DEMO && (
                  <div className="flex items-center gap-3 text-sm">
                    <span role="status">
                      <strong className="font-medium">{STATES[row.state]}.</strong> {row.detail}
                    </span>
                    <Button
                      aria-label={`Run ${row.title}`}
                      disabled={row.state === "running" || row.state === "waiting"}
                      onClick={() => {
                        start.mutate({ path: { name: row.name } });
                      }}
                    >
                      Run
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Result>
      <Problem>{start.isError && problemIn(start.error)}</Problem>
    </Section>
  );
}
