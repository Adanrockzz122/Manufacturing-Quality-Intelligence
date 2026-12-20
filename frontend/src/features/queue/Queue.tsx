import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";

import { ApiFile } from "../../ui/ApiFile";
import type { CapacityPoint, Health, PartPage, RankRange } from "../../api/client";
import {
  declineOptions,
  uncertaintyOptions,
  capacityOptions,
  modelOptions,
  partsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { count, fixed, moment, percent } from "../../lib/format";
import { buttonLook } from "../../ui/Button";
import { Pager } from "../../ui/Pager";
import { ScrollBox } from "../../ui/ScrollBox";
import { ChoiceField, RangeField, SwitchField } from "../../ui/filters";
import { HoldoutResult } from "../../ui/HoldoutResult";
import { Experimental, Term } from "../../ui/labels";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { range, SCORERS } from "../model/names";
import { PAGE_SIZE, SCORED, type QueueSearch } from "../search";
import { capacityOption } from "./options";

const route = getRouteApi("/queue");

export function Queue() {
  const model = useQuery(modelOptions());
  return (
    <>
      <PageHeader title="Inspection queue" badge={<Experimental />}>
        How would the model rank these parts? Each group was scored by a model that had seen only
        earlier parts.
      </PageHeader>
      <Result query={model} what="the model" height={[2740, 3220]}>
        {(data) => (
          <>
            <HoldoutResult caution={data.caution} />
            <Windows health={data.health} />
          </>
        )}
      </Result>
    </>
  );
}

/** All three together, so that nobody picks the one that flatters the model. */
function Windows({ health }: { health: readonly Health[] }) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const query = useQuery(capacityOptions({ path: { scored_by: search.scored } }));
  return (
    <>
      <div className="mt-8 flex flex-wrap items-end gap-x-10 gap-y-4">
        <ChoiceField
          label="Parts"
          value={search.scored}
          onChange={(scored) =>
            void navigate({
              search: (old) => ({ ...old, scored, page: 1 }),
              replace: true,
              resetScroll: false,
            })
          }
          options={health.flatMap(({ scored_by }) => {
            const value = SCORED.find((name) => name === scored_by);
            return value ? [{ value, label: SCORERS[value] ?? value }] : [];
          })}
        />
        <p className="max-w-prose text-sm text-muted">
          ROC-AUC, where 0.5 is chance.{" "}
          {health
            .map(
              (h) =>
                `${SCORERS[h.scored_by] ?? h.scored_by}: ${range({ value: h.roc_auc, low: h.roc_auc_low, high: h.roc_auc_high })}`,
            )
            .join(". ")}
          .
        </p>
      </div>
      <Result query={query} what="the capacity curve" height={[2520, 2840]}>
        {(capacity) => <Loaded capacity={capacity} />}
      </Result>
    </>
  );
}

function Loaded({ capacity }: { capacity: readonly CapacityPoint[] }) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<QueueSearch>) =>
    void navigate({
      search: (old) => ({ ...old, ...change }),
      replace: true,
      resetScroll: false,
    });
  const parts = capacity.length;
  const inspected = Math.max(1, Math.floor((search.inspect / 100) * parts));

  return (
    <>
      <div className="mt-10">
        <Section title="Capacity">
          <div className="mb-6 flex flex-wrap items-end gap-x-10 gap-y-4">
            <RangeField
              label="Share of parts inspected"
              value={search.inspect}
              onChange={(inspect) => {
                set({ inspect });
              }}
              min={5}
              max={50}
              step={5}
              format={(value) => `${value}%`}
            />
            <SwitchField
              label="Show what testing found"
              value={search.results}
              onChange={(results) => {
                set({ results });
              }}
            />
          </div>
          <Capacity capacity={capacity} inspected={inspected} showResults={search.results} />
        </Section>
      </div>
      <Ranking inspected={inspected} set={set} />
    </>
  );
}

function Capacity({
  capacity,
  inspected,
  showResults,
}: {
  capacity: readonly CapacityPoint[];
  inspected: number;
  showResults: boolean;
}) {
  const failures = capacity.at(-1)?.actually_found ?? 0;
  const point = capacity[inspected - 1];
  const option = useMemo(
    () => capacityOption(capacity, inspected, failures, showResults),
    [capacity, inspected, failures, showResults],
  );
  if (!point) return null;
  const random = (failures * inspected) / capacity.length;
  const steps = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5].map((share) =>
    Math.max(1, Math.floor(share * capacity.length)),
  );

  return (
    <div className="grid *:min-w-0 gap-x-10 gap-y-6 lg:grid-cols-[2fr_3fr]">
      <div className="space-y-4">
        <dl className="space-y-4">
          <Figure term="Parts inspected" value={count(inspected)}>
            of {count(capacity.length)}
          </Figure>
          <Figure term="Failures the model expects to find" value={fixed(point.expected_found, 1)}>
            if its scores were right
          </Figure>
          {showResults && (
            <>
              <Figure term="Failures really found" value={count(point.actually_found)}>
                of {count(failures)}
              </Figure>
              <Figure term="Found by picking at random" value={fixed(random, 1)}>
                on average
              </Figure>
            </>
          )}
        </dl>
        {!showResults && (
          <p className="max-w-prose text-sm text-muted">
            These parts were tested long ago. Their results stay hidden until you ask for them, so
            the ranking can be judged as it would be in use.
          </p>
        )}
      </div>
      <div>
        <Chart
          title="Failures found as more parts are inspected"
          summary={
            showResults
              ? `Inspecting the ${count(inspected)} riskiest of ${count(capacity.length)} parts finds ${count(point.actually_found)} of ${count(failures)} failures. Picking at random would find ${fixed(random, 1)}.`
              : `The model expects ${fixed(point.expected_found, 1)} failures among the ${count(inspected)} riskiest parts.`
          }
          height={240}
          option={option}
          table={
            <SimpleTable
              head={[
                "Inspected",
                "Expected",
                ...(showResults ? ["Really found", "At random"] : []),
              ]}
              rows={steps.flatMap((n) => {
                const at = capacity[n - 1];
                return at
                  ? [
                      [
                        count(n),
                        fixed(at.expected_found, 1),
                        ...(showResults
                          ? [count(at.actually_found), fixed((failures * n) / capacity.length, 1)]
                          : []),
                      ],
                    ]
                  : [];
              })}
            />
          }
        />
        <p className="mt-2 text-xs text-muted">
          Dashed: expected by the model.
          {showResults && " Stepped: really found. Straight: picking at random."} Vertical line: the
          share you chose.
        </p>
      </div>
    </div>
  );
}

function Figure({
  term,
  value,
  children,
}: {
  term: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-sm text-muted">{term}</dt>
      <dd>
        <span className="text-lg font-semibold tabular-nums">{value}</span>{" "}
        <span className="text-sm text-muted">{children}</span>
      </dd>
    </div>
  );
}

function Ranking({
  inspected,
  set,
}: {
  inspected: number;
  set: (change: Partial<QueueSearch>) => void;
}) {
  const search = route.useSearch();
  const offset = (search.page - 1) * PAGE_SIZE;
  const query = useQuery({
    ...partsOptions({
      query: {
        scored_by: search.scored,
        limit: PAGE_SIZE,
        offset,
        show_results: search.results,
      },
    }),
    // Keeps the rows in place while the next page loads.
    placeholderData: (previous) => previous,
  });
  const file = new URLSearchParams({
    inspected: String(inspected),
    show_results: String(search.results),
    scored_by: search.scored,
  });
  return (
    <Section title="Ranked parts">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-sm text-muted">
          Select a part to see its score explained. <Keys /> The line marks your capacity.
        </p>
        <ApiFile
          address={`/api/parts/export?${file.toString()}`}
          name="inspection-queue.csv"
          className={buttonLook("quiet")}
        >
          Export {count(inspected)} parts (CSV)
        </ApiFile>
      </div>
      <Result query={query} what="the queue" height={[1886, 1886]}>
        {(page) => <Rows page={page} inspected={inspected} set={set} />}
      </Result>
    </Section>
  );
}

const Keys = () => (
  <span className="hidden lg:inline">
    <kbd className="font-sans font-medium">J</kbd> and{" "}
    <kbd className="font-sans font-medium">K</kbd> move down and up,{" "}
    <kbd className="font-sans font-medium">Enter</kbd> opens.
  </span>
);

function Rows({
  page,
  inspected,
  set,
}: {
  page: PartPage;
  inspected: number;
  set: (change: Partial<QueueSearch>) => void;
}) {
  const search = route.useSearch();
  const body = useRef<HTMLTableSectionElement>(null);
  const pages = Math.max(1, Math.ceil(page.total / PAGE_SIZE));

  useEffect(() => {
    const move = (event: KeyboardEvent) => {
      const step = { j: 1, k: -1 }[event.key.toLowerCase()];
      const typing =
        event.target instanceof HTMLElement &&
        event.target.closest("input, select, textarea, [role=dialog]");
      if (!step || typing || event.ctrlKey || event.metaKey || event.altKey) return;
      const links = [...(body.current?.querySelectorAll("a") ?? [])];
      const at = links.findIndex((link) => link === document.activeElement);
      links[at === -1 ? 0 : Math.min(links.length - 1, Math.max(0, at + step))]?.focus();
    };
    document.addEventListener("keydown", move);
    return () => {
      document.removeEventListener("keydown", move);
    };
  }, []);

  const cell = "h-9 px-3 whitespace-nowrap";
  const ranges = useQuery({ ...uncertaintyOptions(), enabled: search.scored === "holdout" });
  const decline = useQuery(declineOptions());
  const refits = useMemo(
    () => new Map((ranges.data?.parts ?? []).map((r) => [r.part, r])),
    [ranges.data],
  );
  const unlike = useMemo(
    () => new Map((decline.data?.parts ?? []).map((r) => [r.part, r])),
    [decline.data],
  );
  return (
    <>
      <ScrollBox label="Table of ranked parts" className="border-y border-line">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className={`font-medium ${cell}`}>
                Rank
              </th>
              <th scope="col" className={`font-medium ${cell}`}>
                Part
              </th>
              <th scope="col" className={`font-medium ${cell}`}>
                Tested
              </th>
              <th scope="col" className={`text-right font-medium ${cell}`}>
                <Term meaning="The model's estimate of the chance that this part fails. On these parts the estimates were not shown to separate failures from passes.">
                  Risk score
                </Term>
              </th>
              {refits.size > 0 && (
                <th scope="col" className={`font-medium ${cell}`}>
                  <Term meaning="Where this part ranks when the model is fitted again on development parts drawn anew: 90% of 40 refits fall in this range.">
                    If refitted
                  </Term>
                </th>
              )}
              <th scope="col" className={`font-medium ${cell}`}>
                <Term meaning="A part unlike every part the model learned from is not given a score it has no basis for. About 5% of ordinary parts are declined by chance.">
                  Basis
                </Term>
              </th>
              {search.results && (
                <th scope="col" className={`font-medium ${cell}`}>
                  Testing found
                </th>
              )}
            </tr>
          </thead>
          <tbody ref={body}>
            {page.items.map((part) => (
              <tr
                key={part.part_id}
                className={`transition-colors duration-100 hover:bg-surface ${part.risk_rank === inspected ? "border-b-2 border-accent" : "border-b border-line last:border-0"} ${part.risk_rank > inspected ? "text-muted" : ""}`}
              >
                <td className={cell}>{part.risk_rank}</td>
                <td className={cell}>
                  <Link
                    to="/queue/$partId"
                    params={{ partId: part.part_id }}
                    search={search}
                    className={`font-mono ${LINK}`}
                  >
                    {part.part_id}
                  </Link>
                  {part.risk_rank === inspected && (
                    <span className="sr-only"> Last part within capacity</span>
                  )}
                </td>
                <td className={cell}>{moment(part.tested_at)}</td>
                <td className={`text-right ${cell}`}>
                  {unlike.get(part.part_id)?.declined ? (
                    <span className="text-muted">Not scored</span>
                  ) : (
                    percent(part.risk)
                  )}
                </td>
                {refits.size > 0 && (
                  <td className={cell}>
                    <RankBar found={refits.get(part.part_id)} total={page.total} />
                  </td>
                )}
                <td className={cell}>
                  {unlike.get(part.part_id)?.declined
                    ? "Unlike what it learned from"
                    : unlike.has(part.part_id)
                      ? "Like what it learned from"
                      : ""}
                </td>
                {search.results && (
                  <td className={cell}>
                    {part.failed ? <strong className="text-ink">Failed</strong> : "Passed"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
      <Pager
        label="Pages of the queue"
        page={search.page}
        pages={pages}
        onPage={(next) => {
          set({ page: next });
        }}
      >
        {count(page.total)} parts{page.items.length === 0 && ". This page is empty"}
      </Pager>
    </>
  );
}

/** A rank's range over refits, drawn on the whole queue so that its width can be compared. */
function RankBar({ found, total }: { found: RankRange | undefined; total: number }) {
  if (!found) return null;
  const at = (rank: number) => `${(100 * (rank - 1)) / Math.max(1, total - 1)}%`;
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className="relative block h-2 w-24 rounded-xs bg-line">
        <span
          className="absolute inset-y-0 rounded-xs bg-ink"
          style={{
            left: at(found.rank_low),
            width: `max(2px, calc(${at(found.rank_high)} - ${at(found.rank_low)}))`,
          }}
        />
      </span>
      <span>
        {found.rank_low} to {found.rank_high}
      </span>
    </span>
  );
}
