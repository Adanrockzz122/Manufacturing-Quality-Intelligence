import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";

import type { DataQuality, Finding } from "../../api/client";
import { dataQualityOptions } from "../../api/client/@tanstack/react-query.gen";
import { Chart } from "../../charts/Chart";
import { barOption } from "../../charts/lines";
import { count, day, fixed, moment, percent } from "../../lib/format";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";

export function Data() {
  const query = useQuery(dataQualityOptions());
  return (
    <>
      <PageHeader title="Data">
        {query.data
          ? query.data.ok
            ? "The table passed every check that could stop it from being used. Some things are still worth knowing."
            : "The table failed a check, and nothing built on it should be trusted."
          : "What was checked before anything else was worked out?"}
      </PageHeader>
      <Result query={query} what="the data report" height={[1230, 1430]}>
        {(data) => <Loaded data={data} />}
      </Result>
    </>
  );
}

function Loaded({ data }: { data: DataQuality }) {
  const perDay = useMemo(
    () =>
      barOption(
        data.days.map((d) => ({ name: day(d.day), value: d.parts })),
        (value) => `${count(value)} parts`,
      ),
    [data],
  );
  const counts = data.days.map((d) => d.parts);
  return (
    <>
      <Section title="What stood out">
        <p className="mb-5 max-w-prose text-sm text-muted">
          {count(data.parts)} parts and {count(data.signals)} signals. {percent(data.missing_share)}{" "}
          of readings are missing. The signals are anonymous, so something that looks odd may be
          normal for what it measures.
        </p>
        <ul className="space-y-5">
          {data.findings.map((finding) => (
            <li key={finding.rule} className="border-l-2 border-line pl-4">
              <p className="font-medium">
                {finding.severity === "error" ? "Error: " : ""}
                {plain(finding.message)}
              </p>
              <Affected finding={finding} />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="When parts were made">
        <Chart
          title="Parts tested on each day"
          summary={`Between ${count(Math.min(...counts))} and ${count(Math.max(...counts))} parts on a day that has any.`}
          height={220}
          option={perDay}
          table={
            <SimpleTable
              head={["Day", "Parts"]}
              rows={data.days.map((d) => [day(d.day), count(d.parts)])}
            />
          }
        />
        <p className="mt-3 mb-8 max-w-prose text-sm text-muted">
          Days without parts are left out. The files do not say why there were none.
        </p>
        <h3 className="mb-2 font-medium">Gaps of more than a day</h3>
        <SimpleTable
          head={["From", "To", "Hours", "Next part"]}
          rows={data.gaps.map((gap) => [
            moment(gap.start),
            moment(gap.end),
            fixed(gap.hours, 0),
            <Link
              key="link"
              to="/parts/$partId"
              params={{ partId: gap.next_part }}
              className={`font-mono ${LINK}`}
            >
              {gap.next_part}
            </Link>,
          ])}
          save={{
            title: "Gaps of more than a day",
            summary: `${count(data.gaps.length)} gaps between parts.`,
          }}
        />
      </Section>
    </>
  );
}

/** The checks write "3 part(s)", because they run before anyone counts. */
const plain = (message: string) =>
  message.replace(
    /(\d[\d,]*)( [a-z]+)\(s\)/g,
    (_, many: string, what: string) => `${many}${what}${many === "1" ? "" : "s"}`,
  );

const SHOWN = 24;

function Affected({ finding }: { finding: Finding }) {
  if (finding.affected.length === 0) return null;
  const item = (name: string) => {
    if (/^S\d{3}$/.test(name))
      return (
        <Link to="/signals" search={{ signal: name }} hash="signal" className={LINK}>
          {name}
        </Link>
      );
    const part = /^part (\d+)$/.exec(name)?.[1];
    if (part)
      return (
        <Link to="/parts/$partId" params={{ partId: Number(part) }} className={LINK}>
          {name}
        </Link>
      );
    return /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(name) ? moment(name.replace(" ", "T")) : name;
  };
  const list = (names: readonly string[]) => (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-sm">
      {names.map((name) => (
        <li key={name}>{item(name)}</li>
      ))}
    </ul>
  );
  const rest = finding.affected.slice(SHOWN);
  return (
    <div className="mt-2">
      {list(finding.affected.slice(0, SHOWN))}
      {rest.length > 0 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-muted">{count(rest.length)} more</summary>
          <div className="mt-2">{list(rest)}</div>
        </details>
      )}
    </div>
  );
}
