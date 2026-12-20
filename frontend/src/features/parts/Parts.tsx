import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";

import { allPartsOptions, driftOptions } from "../../api/client/@tanstack/react-query.gen";
import { count, day, moment, periodName } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ChoiceField, DateField, SelectField, SwitchField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Pager } from "../../ui/Pager";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { PAGE_SIZE, type PartsSearch } from "../search";

const route = getRouteApi("/parts");

export function Parts() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const set = (change: Partial<PartsSearch>) =>
    void navigate({
      // A new filter starts again from the first page.
      search: (old) => ({ ...old, page: 1, ...change }),
      replace: true,
      resetScroll: false,
    });
  const periods = useQuery(driftOptions()).data?.periods ?? [];
  const shown = search.results || search.result !== "all";
  const query = useQuery({
    ...allPartsOptions({
      query: {
        period: search.period === undefined ? undefined : search.period - 1,
        start: search.from,
        end: search.to,
        result: search.result,
        show_results: search.results,
        sort: search.sort,
        descending: search.descending,
        limit: PAGE_SIZE,
        offset: (search.page - 1) * PAGE_SIZE,
      },
    }),
    placeholderData: (previous) => previous,
  });

  return (
    <>
      <PageHeader title="Parts">
        Every part that was tested. Open one to see how far each of its signals sat from usual.
      </PageHeader>
      <Section title="Find parts">
        <GoTo />
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <SelectField
            label="Period"
            value={String(search.period ?? "all")}
            onChange={(value) => {
              set({ period: value === "all" ? undefined : Number(value) });
            }}
            options={[
              { value: "all", label: "All periods" },
              ...periods.map((p) => ({
                value: String(p.period + 1),
                label: `${periodName(p.period)}, from ${day(p.start)}`,
              })),
            ]}
          />
          <DateField
            label="Tested from"
            value={search.from ?? ""}
            onChange={(from) => {
              set({ from: from || undefined });
            }}
          />
          <DateField
            label="Tested to"
            value={search.to ?? ""}
            onChange={(to) => {
              set({ to: to || undefined });
            }}
          />
          <ChoiceField
            label="Result"
            value={search.result}
            onChange={(result) => {
              set({ result });
            }}
            options={[
              { value: "all", label: "All" },
              { value: "failed", label: "Failed" },
              { value: "passed", label: "Passed" },
            ]}
          />
          <ChoiceField
            label="Order"
            value={search.sort}
            onChange={(sort) => {
              set({ sort, descending: sort === "far" });
            }}
            options={[
              { value: "time", label: "Time" },
              { value: "far", label: "Most unusual" },
            ]}
          />
          <SwitchField
            label="Show what testing found"
            value={shown}
            onChange={(results) => {
              set({ results, result: results ? search.result : "all" });
            }}
          />
        </div>
        <Result query={query} what="the parts" height={[1765, 1785]}>
          {({ total, items }) =>
            items.length === 0 ? (
              <Empty
                title="No part matches"
                action={{
                  label: "Clear filters",
                  run: () => {
                    set({ period: undefined, from: undefined, to: undefined, result: "all" });
                  },
                }}
              >
                Try a wider range of dates, or another period.
              </Empty>
            ) : (
              <>
                <SimpleTable
                  head={[
                    "Part",
                    "Tested",
                    "Period",
                    "Signals measured",
                    "Far from usual",
                    ...(shown ? ["Testing found"] : []),
                  ]}
                  rows={items.map((part) => [
                    <Link
                      key="link"
                      to="/parts/$partId"
                      params={{ partId: part.part_id }}
                      search={search}
                      className={`font-mono ${LINK}`}
                    >
                      {part.part_id}
                    </Link>,
                    moment(part.tested_at),
                    periodName(part.period),
                    count(part.measured),
                    part.far_signals === null ? "nothing before" : count(part.far_signals),
                    ...(shown
                      ? [part.failed ? <strong key="failed">Failed</strong> : "Passed"]
                      : []),
                  ])}
                  save={{
                    title: "Parts",
                    summary: `Page ${search.page} of the parts that match, ${count(total)} in all.`,
                  }}
                />
                <Pager
                  label="Pages of parts"
                  page={search.page}
                  pages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
                  onPage={(page) => {
                    set({ page });
                  }}
                >
                  {count(total)} parts
                </Pager>
              </>
            )
          }
        </Result>
        <p className="mt-5 max-w-prose text-sm text-muted">
          &ldquo;Far from usual&rdquo; counts signals more than three spreads from what passed parts
          read before that period. Being unusual is not the same as failing: most of the unusual
          parts in this data passed.
        </p>
      </Section>
    </>
  );
}

function GoTo() {
  const navigate = route.useNavigate();
  const search = route.useSearch();
  const [text, setText] = useState("");
  const number = Number(text);
  const usable = Number.isInteger(number) && number >= 1 && number < 2 ** 31;
  return (
    <form
      className="mb-5 flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (usable) void navigate({ to: "/parts/$partId", params: { partId: number }, search });
      }}
    >
      <label className="text-xs text-muted">
        Part number
        <input
          inputMode="numeric"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          className="mt-1 block h-control w-32 rounded-sm border border-control bg-surface px-2 text-sm text-ink tabular-nums"
        />
      </label>
      <Button type="submit" disabled={text === "" || !usable}>
        Open
      </Button>
    </form>
  );
}
