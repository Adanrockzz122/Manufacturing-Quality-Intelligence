import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import type { Edition, EditionRequest } from "../../api/client";
import {
  driftOptions,
  oneRecordOptions,
  publishEditionMutation,
  recordsOptions,
  recordsQueryKey,
} from "../../api/client/@tanstack/react-query.gen";
import { useEvidence } from "../../app/evidence";
import { count, day, periodName } from "../../lib/format";
import { Button } from "../../ui/Button";
import { SelectField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { BackLink, PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { whenOf } from "./about";
import { Problem } from "../../ui/Problem";
import { tell } from "../../ui/notice";
import { PrintButton } from "../../ui/PrintButton";

type Key = EditionRequest["sections"][number];
const SECTIONS: readonly { key: Key; label: string }[] = [
  { key: "failures", label: "Failures" },
  { key: "shifts", label: "Shifts" },
  { key: "events", label: "Dates that stand out" },
  { key: "cases", label: "Open cases" },
  { key: "notes", label: "Open notes" },
  { key: "limits", label: "Limits" },
];

export function Reports() {
  const periods = useQuery(driftOptions()).data?.periods ?? [];
  const editions = useQuery(recordsOptions({ query: { kind: "edition" } }));
  const navigate = useNavigate();
  const queries = useQueryClient();
  const publish = useMutation({
    ...publishEditionMutation(),
    onSuccess: async (saved) => {
      tell("Edition made");
      await queries.invalidateQueries({
        queryKey: recordsQueryKey({ query: { kind: "edition" } }),
      });
      void navigate({ to: "/reports/$edition", params: { edition: saved.id } });
    },
  });
  const [period, setPeriod] = useState<string>();
  const [chosen, setChosen] = useState<readonly Key[]>(SECTIONS.map((s) => s.key));
  const latest = periods.at(-1)?.period ?? 7;
  return (
    <>
      <PageHeader title="Reports">
        An edition fixes what was known on the day it was made. The next one says what differs.
      </PageHeader>
      <Section title="Make an edition">
        <SelectField
          label="Period"
          value={period ?? String(latest)}
          onChange={setPeriod}
          options={periods.map((p) => ({
            value: String(p.period),
            label: `${periodName(p.period)}, from ${day(p.start)}`,
          }))}
        />
        <fieldset className="mt-5">
          <legend className="mb-2 text-xs text-muted">Sections, in this order</legend>
          <ul className="space-y-1.5">
            {SECTIONS.map(({ key, label }) => (
              <li key={key}>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    // Limits travel with every report.
                    disabled={key === "limits"}
                    checked={chosen.includes(key)}
                    onChange={(event) => {
                      setChosen(
                        SECTIONS.map((s) => s.key).filter((k) =>
                          k === key ? event.target.checked : chosen.includes(k),
                        ),
                      );
                    }}
                    className="size-4 accent-accent"
                  />
                  {label}
                  {key === "limits" && <span className="text-muted">always included</span>}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <Button
          className="mt-5"
          look="primary"
          busy={publish.isPending}
          disabled={periods.length === 0}
          onClick={() => {
            publish.mutate({
              body: { period: Number(period ?? latest), sections: [...chosen] },
            });
          }}
        >
          Make this edition
        </Button>
        <Problem>{publish.isError && problemIn(publish.error)}</Problem>
      </Section>
      <Section title="Editions">
        <Result query={editions} what="the editions" height={[75, 75]}>
          {(rows) =>
            rows.length === 0 ? (
              <Empty title="No edition yet">
                Choose a period above and make the first. Editions are kept in this product and sent
                nowhere.
              </Empty>
            ) : (
              <SimpleTable
                head={["Report", "Made", "What differed"]}
                rows={rows.map((row) => [
                  <Link
                    key="link"
                    to="/reports/$edition"
                    params={{ edition: row.id }}
                    className={LINK}
                  >
                    {row.title}, edition {row.id}
                  </Link>,
                  whenOf(row),
                  row.content.kind === "edition"
                    ? `${count(row.content.changed.length)} ${row.content.changed.length === 1 ? "line" : "lines"}`
                    : "",
                ])}
              />
            )
          }
        </Result>
      </Section>
    </>
  );
}

const route = getRouteApi("/reports/$edition");

const BACK = <BackLink to="/reports">Back to the reports</BackLink>;

export function EditionPage() {
  const { edition } = route.useParams();
  const query = useQuery(oneRecordOptions({ path: { record_id: edition } }));
  return (
    <>
      {!query.data && <p className="mb-6">{BACK}</p>}
      <Result query={query} what="the edition" height={700}>
        {(row) =>
          row.content.kind === "edition" ? (
            <Sheet title={row.title} made={whenOf(row)} edition={row.content} />
          ) : (
            <Empty title="This is not a report">It is a {row.kind}.</Empty>
          )
        }
      </Result>
    </>
  );
}

function Sheet({ title, made, edition }: { title: string; made: string; edition: Edition }) {
  const { credit } = useEvidence();
  return (
    <article className="max-w-3xl">
      <PageHeader title={title} back={BACK} actions={<PrintButton />}>
        {made}
      </PageHeader>
      <section className="mb-6 border-l-2 border-ink pl-4">
        <h2 className="text-md font-semibold">What differs from the edition before</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {edition.changed.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      {edition.sections.map((section) => (
        <section key={section.key} className="mb-6 break-inside-avoid">
          <h2 className="mb-2 text-md font-semibold">{section.title}</h2>
          {section.lines.map((line) => (
            <p key={line} className="mb-1 max-w-prose">
              {line}
            </p>
          ))}
          {section.table && (
            <div className="mt-3">
              <SimpleTable
                head={section.table.head}
                rows={section.table.rows}
                save={{ title: `${title}: ${section.title}`, summary: section.lines.join(" ") }}
              />
            </div>
          )}
        </section>
      ))}
      <p className="border-t border-line pt-3 text-xs text-muted">
        Made by Manufacturing Quality Intelligence {edition.version} from data{" "}
        {edition.data_sha256.slice(0, 8)}. {credit}
      </p>
    </article>
  );
}
