import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useId, useState, type ReactNode } from "react";

import type { Case, Change, Record as Saved } from "../../api/client";
import {
  oneRecordOptions,
  recordHistoryOptions,
  recordsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { count } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ChoiceField, SelectField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { addressOf, insideAddress, nameOf, whenOf } from "./about";
import { useRecords } from "./Notes";

/** The generated type leaves the kind open, because the API fills it in. */
type Draft = Case & { kind: "case" };

const BLANK: Draft = {
  kind: "case",
  question: "",
  evidence: [],
  explanations: [],
  actions: [],
  decision: "",
  signature: [],
};

export function Cases() {
  const query = useQuery(recordsOptions({ query: { kind: "case" } }));
  const navigate = useNavigate();
  const { write, problem } = useRecords();
  const [question, setQuestion] = useState("");
  const id = useId();
  return (
    <>
      <PageHeader title="Cases">
        Finding a change is the start. A case holds what was asked, what speaks for and against each
        explanation, and what was decided.
      </PageHeader>
      <Section title="Open a case">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const asked = question.trim();
            if (!asked) return;
            write.mutate(
              { body: { title: asked, status: "open", content: { ...BLANK, question: asked } } },
              {
                onSuccess: (saved) =>
                  void navigate({ to: "/cases/$caseId", params: { caseId: saved.id } }),
              },
            );
          }}
        >
          <div className="w-96 max-w-full">
            <label htmlFor={id} className="mb-1 block text-xs text-muted">
              What do you want to know?
            </label>
            <input
              id={id}
              value={question}
              maxLength={300}
              placeholder="What changed around 4 September?"
              onChange={(event) => {
                setQuestion(event.target.value);
              }}
              className="h-8 w-full rounded-sm border border-control bg-surface px-2 text-sm placeholder:text-muted"
            />
          </div>
          <Button type="submit" look="primary" disabled={!question.trim() || write.isPending}>
            Open case
          </Button>
        </form>
        <p role="alert" className="mt-2 text-sm font-medium">
          {problem}
        </p>
      </Section>
      <Section title="All cases">
        <Result query={query} what="the cases" height={240}>
          {(cases) =>
            cases.length === 0 ? (
              <Empty title="No case yet">
                Ask a question above, or open one from an event on the Changes screen.
              </Empty>
            ) : (
              <SimpleTable
                head={["Case", "Status", "Evidence", "To do", "Last change"]}
                rows={cases.map((row) => {
                  const content = row.content.kind === "case" ? row.content : BLANK;
                  return [
                    <Link
                      key="link"
                      to="/cases/$caseId"
                      params={{ caseId: row.id }}
                      className={LINK}
                    >
                      {row.title}
                    </Link>,
                    row.status === "open" ? "Open" : "Closed",
                    count(content.evidence?.length ?? 0),
                    count(content.actions?.filter((a) => !a.done).length ?? 0),
                    whenOf(row),
                  ];
                })}
                save={{ title: "Cases", summary: `${count(cases.length)} cases.` }}
              />
            )
          }
        </Result>
      </Section>
    </>
  );
}

const route = getRouteApi("/cases/$caseId");

export function CasePage() {
  const { caseId } = route.useParams();
  const query = useQuery(oneRecordOptions({ path: { record_id: caseId } }));
  return (
    <>
      <p className="mb-4 text-sm print:hidden">
        <Link to="/cases" className={LINK}>
          Back to the cases
        </Link>
      </p>
      <Result query={query} what="the case" height={700}>
        {(row) =>
          row.content.kind === "case" ? (
            <Editor key={`${row.id}-${row.version}`} row={row} saved={row.content} />
          ) : (
            <Empty title="This is not a case">It is a {row.kind}.</Empty>
          )
        }
      </Result>
    </>
  );
}

function Editor({ row, saved }: { row: Saved; saved: Draft }) {
  const [draft, setDraft] = useState<Draft>(saved);
  const { change, problem } = useRecords();
  const { evidence = [], explanations = [], actions = [], decision = "" } = draft;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const closed = row.status === "closed";
  const edit = (part: Partial<Case>) => {
    setDraft({ ...draft, ...part });
  };
  const save = (status = row.status) => {
    change.mutate({
      path: { record_id: row.id },
      body: {
        title: draft.question.trim() || row.title,
        about: row.about,
        status,
        content: draft,
        version: row.version,
      },
    });
  };
  return (
    <>
      <PageHeader title={row.title}>
        {closed ? "Closed" : "Open"}. {whenOf(row)}.{" "}
        {row.about && (
          <a href={addressOf(row.about)} className={LINK}>
            It began with {nameOf(row.about)}
          </a>
        )}
      </PageHeader>
      <div className="sticky top-12 z-10 mb-6 flex flex-wrap items-center gap-3 border-y border-line bg-bg py-3 lg:top-0 print:hidden">
        <Button
          look="primary"
          disabled={!dirty || change.isPending}
          onClick={() => {
            save();
          }}
        >
          Save
        </Button>
        <Button
          disabled={change.isPending || (!closed && !decision.trim())}
          onClick={() => {
            save(closed ? "open" : "closed");
          }}
        >
          {closed ? "Reopen" : "Close case"}
        </Button>
        <Button
          onClick={() => {
            window.print();
          }}
        >
          Print
        </Button>
        <span className="text-sm text-muted" role="status">
          {dirty
            ? "Not saved yet"
            : !closed && !decision.trim()
              ? "Write down a decision to be able to close it"
              : "Saved"}
        </span>
        <span role="alert" className="text-sm font-medium">
          {problem}
        </span>
      </div>

      <Section title="Question">
        <Field
          label="What do you want to know?"
          value={draft.question}
          onChange={(question) => {
            edit({ question });
          }}
        />
      </Section>

      <Section title="Evidence">
        {evidence.length === 0 ? (
          <p className="text-sm text-muted">
            Copy the address of any screen: it holds the filters, so it shows the same thing again.
          </p>
        ) : (
          <ul className="max-w-3xl">
            {evidence.map((item, index) => (
              <li key={index} className="border-t border-line py-3">
                <a href={item.address} className={LINK}>
                  {item.title}
                </a>
                <p className="mt-1 max-w-prose text-sm whitespace-pre-line">{item.summary}</p>
                <Button
                  className="mt-2 print:hidden"
                  aria-label={`Remove evidence: ${item.title}`}
                  onClick={() => {
                    edit({ evidence: evidence.filter((_, i) => i !== index) });
                  }}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        <EvidenceForm
          onAdd={(item) => {
            edit({ evidence: [...evidence, item] });
          }}
        />
      </Section>

      <Section title="Explanations">
        <p className="mb-4 max-w-prose text-sm text-muted">
          These are people&apos;s ideas, not findings of the product. List more than one, and write
          down what would count against each before you look.
        </p>
        <ul className="max-w-3xl space-y-4">
          {explanations.map((item, index) => {
            const set = (part: Partial<typeof item>) => {
              edit({
                explanations: explanations.map((e, i) => (i === index ? { ...e, ...part } : e)),
              });
            };
            return (
              <li key={index} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                <Field
                  label={`Explanation ${index + 1}`}
                  value={item.text}
                  onChange={(text) => {
                    set({ text });
                  }}
                />
                <Field
                  label="What would count against it"
                  value={item.against ?? ""}
                  onChange={(against) => {
                    set({ against });
                  }}
                />
                <SelectField
                  label="Our view"
                  value={item.standing ?? "open"}
                  onChange={(standing) => {
                    set({ standing });
                  }}
                  options={[
                    { value: "open", label: "Open" },
                    { value: "ruled out", label: "Ruled out" },
                    { value: "supported", label: "Supported, not proved" },
                  ]}
                />
                <div className="self-end print:hidden">
                  <Button
                    aria-label={`Remove explanation ${index + 1}`}
                    onClick={() => {
                      edit({ explanations: explanations.filter((_, i) => i !== index) });
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        <AddLine
          label="Another explanation"
          button="Add explanation"
          onAdd={(text) => {
            edit({ explanations: [...explanations, { text, against: "", standing: "open" }] });
          }}
        />
        {explanations.length === 1 && (
          <p className="mt-2 text-sm">
            There is only one explanation. With nothing to compare it to, it will always look right.
          </p>
        )}
      </Section>

      <Section title="To do">
        <ul className="max-w-3xl">
          {actions.map((item, index) => (
            <li key={index} className="flex items-center justify-between gap-4 py-1.5">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={item.done ?? false}
                  onChange={(event) => {
                    edit({
                      actions: actions.map((a, i) =>
                        i === index ? { ...a, done: event.target.checked } : a,
                      ),
                    });
                  }}
                  className="size-4 accent-accent"
                />
                <span className={item.done ? "text-muted line-through" : ""}>{item.text}</span>
              </label>
              <Button
                className="print:hidden"
                aria-label={`Remove: ${item.text}`}
                onClick={() => {
                  edit({ actions: actions.filter((_, i) => i !== index) });
                }}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <AddLine
          label="Something to check or do"
          button="Add to list"
          onAdd={(text) => {
            edit({ actions: [...actions, { text, done: false }] });
          }}
        />
      </Section>

      <Section title="Decision">
        <Field
          label="What was decided, and why"
          value={decision}
          long
          onChange={(next) => {
            edit({ decision: next });
          }}
        />
        <p className="mt-2 max-w-prose text-sm text-muted">
          &ldquo;We do not know&rdquo; is a decision too, and helps the next person.
        </p>
      </Section>
      <History id={row.id} />
    </>
  );
}

function Field({
  label,
  value,
  onChange,
  long = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  long?: boolean;
}) {
  const id = useId();
  const look = "w-full max-w-prose rounded-sm border border-control bg-surface px-2 text-sm";
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-muted">
        {label}
      </label>
      {long ? (
        <textarea
          id={id}
          value={value}
          rows={4}
          maxLength={4000}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className={`${look} py-1`}
        />
      ) : (
        <input
          id={id}
          value={value}
          maxLength={300}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className={`${look} h-8`}
        />
      )}
    </div>
  );
}

function AddLine({
  label,
  button,
  onAdd,
}: {
  label: string;
  button: string;
  onAdd: (text: string) => void;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-3 print:hidden"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim());
        setText("");
      }}
    >
      <div className="w-96 max-w-full">
        <Field label={label} value={text} onChange={setText} />
      </div>
      <Button type="submit" disabled={!text.trim()}>
        {button}
      </Button>
    </form>
  );
}

function EvidenceForm({
  onAdd,
}: {
  onAdd: (item: { title: string; address: string; summary: string }) => void;
}) {
  const [title, setTitle] = useState("");
  const [address, setAddress] = useState("");
  const [summary, setSummary] = useState("");
  const inside = insideAddress(address);
  const row = (children: ReactNode) => <div className="max-w-prose">{children}</div>;
  return (
    <details className="mt-4 print:hidden">
      <summary className="cursor-pointer text-sm font-medium">Add evidence</summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!inside || !title.trim()) return;
          onAdd({ title: title.trim(), address: inside, summary });
          setTitle("");
          setAddress("");
          setSummary("");
        }}
      >
        {row(<Field label="What it shows" value={title} onChange={setTitle} />)}
        {row(<Field label="Address of the screen" value={address} onChange={setAddress} />)}
        {address && !inside && (
          <p className="text-sm font-medium">Use the address of a screen in this product.</p>
        )}
        {row(
          <Field
            label="What it says, in its own numbers"
            value={summary}
            onChange={setSummary}
            long
          />,
        )}
        <Button type="submit" disabled={!inside || !title.trim()}>
          Add evidence
        </Button>
      </form>
    </details>
  );
}

const ACTIONS: Record<Change["action"], string> = {
  created: "Opened",
  changed: "Changed",
  removed: "Removed",
};

function History({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    ...recordHistoryOptions({ path: { record_id: id } }),
    enabled: open,
    staleTime: 0,
  });
  return (
    <Section title="History">
      <ChoiceField
        label="Every change is kept"
        value={open ? "shown" : "hidden"}
        onChange={(next) => {
          setOpen(next === "shown");
        }}
        options={[
          { value: "hidden", label: "Hide" },
          { value: "shown", label: "Show" },
        ]}
      />
      {open && (
        <div className="mt-4">
          <Result query={query} what="the history" height={120}>
            {(changes) => (
              <SimpleTable
                head={["When", "What", "Version", "Status", "By"]}
                rows={changes.map((c) => [
                  new Date(c.at).toLocaleString("en-GB"),
                  ACTIONS[c.action],
                  count(c.version),
                  c.status === "open" ? "Open" : "Closed",
                  c.by || "not recorded",
                ])}
              />
            )}
          </Result>
        </div>
      )}
    </Section>
  );
}
