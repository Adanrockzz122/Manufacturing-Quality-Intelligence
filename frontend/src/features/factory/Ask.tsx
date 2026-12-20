import { useMutation, useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";

import { inside } from "../../lib/address";
import type { CausalEdge, Dossier as DossierData } from "../../api/client";
import {
  askRouteMutation,
  causalReadinessMutation,
  dossierOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { Button, buttonLook } from "../../ui/Button";
import { ChoiceField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Problem } from "../../ui/Problem";
import { TextArea, TextField } from "../../ui/field";

const EXAMPLES = [
  "What changed in early September?",
  "Tell me about S060",
  "Why did failures go up?",
  "How good is the model?",
];

export function Ask() {
  const [question, setQuestion] = useState("");
  const ask = useMutation({ ...askRouteMutation() });
  const send = (text: string) => {
    setQuestion(text);
    ask.mutate({ body: { question: text } });
  };
  return (
    <>
      <PageHeader title="Ask">
        Questions answered by the product&apos;s own analyses, with no language model. Every number
        links to where it came from, and each answer says what the data cannot say.
      </PageHeader>
      <Section title="Question">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (question.trim().length >= 2) send(question.trim());
          }}
        >
          <TextField
            label="Ask about a date, a signal, failures or the model"
            className="min-w-0 max-w-3xl flex-1 basis-80"
            maxLength={300}
            value={question}
            onChange={setQuestion}
          />
          <Button type="submit" look="primary" busy={ask.isPending} disabled={!question.trim()}>
            Ask
          </Button>
        </form>
        <p className="mt-5 mb-2 text-xs text-muted">Or try one of these</p>
        <ul className="flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <li key={e}>
              <Button
                onClick={() => {
                  send(e);
                }}
              >
                {e}
              </Button>
            </li>
          ))}
        </ul>
        <Problem>{ask.isError && problemIn(ask.error)}</Problem>
      </Section>
      {ask.data && (
        <Section title="Answer">
          <div role="status" className="max-w-prose space-y-2">
            {ask.data.answer.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          {ask.data.receipts.length > 0 && (
            <div className="mt-5">
              <SimpleTable
                head={["Claim", "Value", "Source"]}
                rows={ask.data.receipts.map((r) => [
                  <a key="view" href={inside(r.view)} className={LINK}>
                    {r.claim}
                  </a>,
                  r.value,
                  <code key="source" className="text-xs">
                    {r.source}
                  </code>,
                ])}
              />
            </div>
          )}
          <h3 className="mt-6 mb-2 font-medium">What the data cannot say</h3>
          <ul className="max-w-prose list-disc space-y-1 pl-5 text-sm">
            {ask.data.cannot_say.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

const EXAMPLE_DIAGRAM =
  "Batch -> Heat\nBatch -> Failure\nHeat -> Failure\nHeat -> Inspection\nFailure -> Inspection";

export function Causal() {
  const [text, setText] = useState(EXAMPLE_DIAGRAM);
  const [cause, setCause] = useState("Heat");
  const [effect, setEffect] = useState("Failure");
  const [recorded, setRecorded] = useState<string[]>([]);
  const check = useMutation({ ...causalReadinessMutation() });
  const edges: CausalEdge[] = text
    .split("\n")
    .map((line) => line.split(/->|→/).map((s) => s.trim()))
    .flatMap(([source, target]) => (source && target ? [{ source, target }] : []));
  const unread =
    text.split("\n").findIndex((line) => line.trim() && !/\S\s*(->|→)\s*\S/.test(line)) + 1;
  const nodes = [...new Set(edges.flatMap((e) => [e.source, e.target]))];
  return (
    <>
      <PageHeader title="Causal readiness">
        Draw what you think affects what. The product lists what else could explain the same link,
        what would have to be recorded, and whether records could ever answer. The diagram is your
        assumption, not a finding.
      </PageHeader>
      <Section title="Your diagram">
        <TextArea
          mono
          label="One arrow on each line, such as Heat -> Failure"
          rows={6}
          value={text}
          onChange={setText}
          problem={unread > 0 && `Line ${unread} has no arrow. Write it as Heat -> Failure.`}
        />
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-4">
          <ChoiceField
            label="Suspected cause"
            value={cause}
            onChange={setCause}
            options={nodes.map((n) => ({ value: n, label: n }))}
          />
          <ChoiceField
            label="Effect"
            value={effect}
            onChange={setEffect}
            options={nodes.map((n) => ({ value: n, label: n }))}
          />
        </div>
        <fieldset className="mt-4">
          <legend className="mb-2 text-xs text-muted">Recorded</legend>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {nodes.map((n) => (
              <li key={n}>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={recorded.includes(n)}
                    onChange={(event) => {
                      setRecorded(
                        event.target.checked ? [...recorded, n] : recorded.filter((x) => x !== n),
                      );
                    }}
                    className="size-4 accent-accent"
                  />
                  {n}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <Button
          className="mt-4"
          look="primary"
          busy={check.isPending}
          needs={
            (unread > 0 && "Correct the diagram above first.") ||
            (edges.length === 0 && "Draw at least one arrow.") ||
            (!nodes.includes(cause) && "Choose the suspected cause.") ||
            (!nodes.includes(effect) && "Choose the effect.") ||
            (cause === effect && "The cause and the effect must differ.")
          }
          onClick={() => {
            check.mutate({ body: { edges, cause, effect, recorded } });
          }}
        >
          What would it take?
        </Button>
        <Problem>{check.isError && problemIn(check.error)}</Problem>
      </Section>
      {check.data && (
        <Section title="If your diagram is right">
          <p className="max-w-prose font-medium" role="status">
            {check.data.verdict}
          </p>
          <SimpleTable
            head={["", ""]}
            rows={[
              [
                "Other paths that could make the same link",
                check.data.backdoor_paths.join("; ") || "None drawn",
              ],
              [
                "Adjust for",
                check.data.adjust_for === null
                  ? "No set of recorded conditions is enough"
                  : check.data.adjust_for.join(", ") || "Nothing",
              ],
              ["Never adjust for", check.data.do_not_adjust_for.join(", ") || "Nothing"],
              ["Would have to be recorded", check.data.must_record.join(", ") || "Nothing more"],
            ]}
          />
          <h3 className="mt-6 mb-2 font-medium">Rivals no diagram rules out</h3>
          <ul className="max-w-prose list-disc space-y-1 pl-5 text-sm">
            {check.data.rivals.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="mt-3 max-w-prose text-sm text-muted">
            To test the cause itself, change it on purpose:{" "}
            <Link to="/experiments" className={LINK}>
              plan a trial
            </Link>
            .
          </p>
        </Section>
      )}
    </>
  );
}

const SUBJECTS = [
  { value: "model", label: "Risk score" },
  { value: "change-dating", label: "Change dating" },
  { value: "events", label: "Events" },
  { value: "failure-monitor", label: "Failure monitor" },
  { value: "whole-process", label: "Whole process" },
] as const;
type Subject = (typeof SUBJECTS)[number]["value"];
const route = getRouteApi("/dossier");

const asMarkdown = (dossier: DossierData) =>
  [
    `# ${dossier.title}`,
    "",
    "## Gaps",
    ...dossier.gaps.map((g) => `- ${g}`),
    ...dossier.sections.flatMap((s) => ["", `## ${s.heading}`, ...s.lines.map((l) => `- ${l}`)]),
    "",
    `Standard: ${dossier.standard}`,
  ].join("\n");

export function Dossier() {
  const { subject } = route.useSearch();
  const navigate = route.useNavigate();
  const query = useQuery(dossierOptions({ path: { subject } }));
  return (
    <>
      <PageHeader
        title="Validation dossier"
        actions={
          query.data && (
            <a
              href={`data:text/markdown;charset=utf-8,${encodeURIComponent(asMarkdown(query.data))}`}
              download={`dossier-${query.data.subject}.md`}
              className={buttonLook("quiet")}
            >
              Download as Markdown
            </a>
          )
        }
      >
        Everything known about a model or monitor, with what is missing first. It claims to meet no
        named standard: that needs someone qualified to check it.
      </PageHeader>
      <ChoiceField
        label="About"
        value={subject}
        onChange={(next: Subject) => {
          void navigate({ search: { subject: next }, replace: true });
        }}
        options={SUBJECTS}
      />
      <Result query={query} what="the dossier" height={[1410, 1750]}>
        {(d) => <Written dossier={d} />}
      </Result>
    </>
  );
}

function Written({ dossier }: { dossier: DossierData }) {
  return (
    <article className="mt-6 max-w-prose wrap-anywhere">
      <h2 className="text-lg font-semibold">{dossier.title}</h2>
      <Section title="Gaps">
        <ul className="list-disc space-y-1 pl-5">
          {dossier.gaps.map((g) => (
            <li key={g} className="font-medium">
              {g}
            </li>
          ))}
        </ul>
      </Section>
      {dossier.sections.map((s) => (
        <Section key={s.heading} title={s.heading}>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {s.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </Section>
      ))}
      <p className="text-sm text-muted">{dossier.standard}</p>
    </article>
  );
}
