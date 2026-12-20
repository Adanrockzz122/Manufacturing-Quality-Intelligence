import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";

import { inside } from "../../lib/address";
import type { Case, Change, Record as Saved } from "../../api/client";
import {
  oneRecordOptions,
  recordHistoryOptions,
  recordsOptions,
} from "../../api/client/@tanstack/react-query.gen";
import { count, stamp } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ChoiceField, SelectField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { BackLink, PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";
import { Empty } from "../../ui/states";
import { addressOf, insideAddress, nameOf, whenOf } from "./about";
import { useRecords } from "./Notes";
import { Problem } from "../../ui/Problem";
import { Ask } from "../../ui/Confirm";
import { TextArea, TextField } from "../../ui/field";
import { tell } from "../../ui/notice";
import { PrintButton } from "../../ui/PrintButton";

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
          <TextField
            label="What do you want to know?"
            className="w-96"
            maxLength={300}
            placeholder="What changed around 4 September?"
            value={question}
            onChange={setQuestion}
          />
          <Button
            type="submit"
            look="primary"
            busy={write.isPending}
            needs={!question.trim() && "Write a question first."}
          >
            Open case
          </Button>
        </form>
        <Problem>{problem}</Problem>
      </Section>
      <Section title="All cases">
        <Result query={query} what="the cases" height={[75, 75]}>
          {(cases) =>
            cases.length === 0 ? (
              <Empty title="No case yet">
                Ask a question above, or open a case from a date that stands out under{" "}
                <Link to="/changes" className={LINK}>
                  Changes
                </Link>
                .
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

const BACK = <BackLink to="/cases">Back to the cases</BackLink>;

export function CasePage() {
  const { caseId } = route.useParams();
  const query = useQuery(oneRecordOptions({ path: { record_id: caseId } }));
  return (
    <>
      {!query.data && <p className="mb-6">{BACK}</p>}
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
  const leaving = useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: dirty,
    withResolver: true,
  });
  const edit = (part: Partial<Case>) => {
    setDraft({ ...draft, ...part });
  };
  const save = (status = row.status) => {
    const done =
      status === row.status ? "Case saved" : status === "closed" ? "Case closed" : "Case reopened";
    const onSuccess = () => {
      tell(done);
    };
    const request = {
      path: { record_id: row.id },
      body: {
        title: draft.question.trim() || row.title,
        about: row.about,
        status,
        content: draft,
        version: row.version,
      },
    };
    change.mutate(request, { onSuccess });
  };
  return (
    <>
      <PageHeader title={row.title} back={BACK} actions={<PrintButton />}>
        {closed ? "Closed" : "Open"}. {whenOf(row)}.{" "}
        {row.about && (
          <a href={inside(addressOf(row.about))} className={LINK}>
            It began with {nameOf(row.about)}
          </a>
        )}
      </PageHeader>
      <div className="sticky top-14 z-10 mb-6 flex flex-wrap items-center gap-3 border-y border-line bg-bg py-3 lg:top-0 print:hidden">
        <Button
          look="primary"
          busy={change.isPending}
          disabled={!dirty}
          onClick={() => {
            save();
          }}
        >
          Save
        </Button>
        <span
          className={`ml-auto text-sm md:order-last ${dirty ? "font-medium" : "text-muted"}`}
          role="status"
        >
          {dirty ? "Not saved yet" : "Saved"}
        </span>
        <Button
          needs={!closed && !decision.trim() && "Write down a decision to close the case."}
          onClick={() => {
            save(closed ? "open" : "closed");
          }}
        >
          {closed ? "Reopen" : "Close case"}
        </Button>
        <Problem className="">{problem}</Problem>
      </div>
      <Ask
        open={leaving.status === "blocked"}
        onOpenChange={(open) => {
          if (!open) leaving.reset?.();
        }}
        title="Leave without saving?"
        action="Leave"
        keep="Stay"
        onConfirm={() => leaving.proceed?.()}
      >
        What you changed in this case is not saved yet, and would be lost.
      </Ask>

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
                <a href={inside(item.address)} className={LINK}>
                  {item.title}
                </a>
                <p className="mt-1 max-w-prose text-sm whitespace-pre-line">{item.summary}</p>
                <Button
                  look="plain"
                  className="mt-1 -ml-3 print:hidden"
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
                    look="plain"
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
                look="plain"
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
  return long ? (
    <TextArea label={label} value={value} onChange={onChange} rows={4} maxLength={4000} />
  ) : (
    <TextField label={label} value={value} onChange={onChange} maxLength={300} />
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
        {row(
          <TextField
            label="Address of the screen"
            value={address}
            onChange={setAddress}
            maxLength={300}
            problem={address !== "" && !inside && "Use the address of a screen in this product."}
            hint="Copy it from the browser. It holds the filters."
          />,
        )}
        {row(
          <Field
            label="What it says, in its own numbers"
            value={summary}
            onChange={setSummary}
            long
          />,
        )}
        <Button
          type="submit"
          needs={title.trim() ? !inside && "Give the address of a screen." : "Say what it shows."}
        >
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
                  stamp(c.at),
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
