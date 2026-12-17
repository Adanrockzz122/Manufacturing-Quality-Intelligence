import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";

import type { Record as Saved } from "../../api/client";
import {
  changeRecordMutation,
  recordsOptions,
  removeRecordMutation,
  writeRecordMutation,
} from "../../api/client/@tanstack/react-query.gen";
import { count } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ChoiceField } from "../../ui/filters";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { problemIn, Result } from "../../ui/Result";
import { Empty } from "../../ui/states";
import { addressOf, nameOf, whenOf } from "./about";

/** Writes, changes and removes records, and refreshes every list that could show them. */
export function useRecords() {
  const queries = useQueryClient();
  const onSuccess = () =>
    queries.invalidateQueries({
      predicate: ({ queryKey }) => {
        const [key] = queryKey as [{ _id?: string }?];
        return ["records", "oneRecord", "similarEvents"].includes(key?._id ?? "");
      },
    });
  const write = useMutation({ ...writeRecordMutation(), onSuccess });
  const change = useMutation({ ...changeRecordMutation(), onSuccess });
  const remove = useMutation({ ...removeRecordMutation(), onSuccess });
  const problem = [write, change, remove].find((m) => m.isError)?.error;
  return { write, change, remove, problem: problem ? problemIn(problem) : undefined };
}

/** What a record needs to be changed: everything it has, and the version it was read at. */
export const toChange = (row: Saved, change: Partial<Pick<Saved, "title" | "status">> = {}) => {
  if (row.content.kind === "edition") throw new Error("an edition cannot be changed");
  return {
    title: row.title,
    about: row.about,
    status: row.status,
    content: row.content,
    version: row.version,
    ...change,
  };
};

/** Notes about one thing, on the page of that thing. */
export function Notes({ about }: { about: string }) {
  const query = useQuery(recordsOptions({ query: { about, kind: "note" } }));
  const [writing, setWriting] = useState(false);
  return (
    <section aria-label={`Notes about ${nameOf(about)}`} className="mb-8 print:hidden">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-medium">Notes</p>
        {!writing && (
          <Button
            onClick={() => {
              setWriting(true);
            }}
          >
            Write a note
          </Button>
        )}
        {query.data?.length === 0 && !writing && (
          <span className="text-sm text-muted">Nobody has written one yet.</span>
        )}
      </div>
      {writing && (
        <NoteForm
          about={about}
          onDone={() => {
            setWriting(false);
          }}
        />
      )}
      {query.data && query.data.length > 0 && <NoteList notes={query.data} />}
    </section>
  );
}

function NoteForm({ about, onDone }: { about: string; onDone: () => void }) {
  const id = useId();
  const { write, problem } = useRecords();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  return (
    <form
      className="mt-3 max-w-prose space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) return;
        write.mutate(
          { body: { title: title.trim(), about, status: "open", content: { kind: "note", text } } },
          { onSuccess: onDone },
        );
      }}
    >
      <div>
        <label htmlFor={`${id}-title`} className="mb-1 block text-xs text-muted">
          In a few words
        </label>
        <input
          id={`${id}-title`}
          value={title}
          maxLength={300}
          autoFocus
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          className="h-8 w-full rounded-sm border border-control bg-surface px-2 text-sm"
        />
      </div>
      <div>
        <label htmlFor={`${id}-text`} className="mb-1 block text-xs text-muted">
          More, if needed
        </label>
        <textarea
          id={`${id}-text`}
          value={text}
          rows={3}
          maxLength={4000}
          onChange={(event) => {
            setText(event.target.value);
          }}
          className="w-full rounded-sm border border-control bg-surface px-2 py-1 text-sm"
        />
      </div>
      <p role="alert" className="text-sm font-medium">
        {problem}
      </p>
      <div className="flex gap-2">
        <Button type="submit" look="primary" disabled={!title.trim() || write.isPending}>
          Save note
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

function NoteList({ notes, showAbout = false }: { notes: readonly Saved[]; showAbout?: boolean }) {
  const { change, remove, problem } = useRecords();
  const [removing, setRemoving] = useState<number | null>(null);
  return (
    <>
      <p role="alert" className="text-sm font-medium">
        {problem}
      </p>
      <ul className="mt-3 max-w-3xl">
        {notes.map((note) => (
          <li key={note.id} className="border-t border-line py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <p className={note.status === "closed" ? "text-muted" : "font-medium"}>
                {note.title}
                {note.status === "closed" && " (settled)"}
              </p>
              <p className="text-xs text-muted">{whenOf(note)}</p>
            </div>
            {note.content.kind === "note" && note.content.text && (
              <p className="mt-1 max-w-prose text-sm whitespace-pre-line">{note.content.text}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              {showAbout && note.about && (
                <a href={addressOf(note.about)} className={LINK}>
                  About {nameOf(note.about)}
                </a>
              )}
              <Button
                aria-label={`${note.status === "open" ? "Settle" : "Reopen"}: ${note.title}`}
                onClick={() => {
                  change.mutate({
                    path: { record_id: note.id },
                    body: toChange(note, { status: note.status === "open" ? "closed" : "open" }),
                  });
                }}
              >
                {note.status === "open" ? "Settle" : "Reopen"}
              </Button>
              {removing === note.id ? (
                <>
                  <span>Remove it?</span>
                  <Button
                    onClick={() => {
                      remove.mutate({ path: { record_id: note.id } });
                      setRemoving(null);
                    }}
                  >
                    Remove
                  </Button>
                  <Button
                    onClick={() => {
                      setRemoving(null);
                    }}
                  >
                    Keep
                  </Button>
                </>
              ) : (
                <Button
                  aria-label={`Remove: ${note.title}`}
                  onClick={() => {
                    setRemoving(note.id);
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Every note, so that nothing written down is lost on the page of one signal. */
export function AllNotes() {
  const [status, setStatus] = useState<"open" | "closed">("open");
  const query = useQuery(recordsOptions({ query: { kind: "note", status } }));
  return (
    <>
      <PageHeader title="Notes">
        What people concluded, wherever they wrote it. Notes are on every signal, part and event.
      </PageHeader>
      <Section title={status === "open" ? "Still open" : "Settled"}>
        <ChoiceField
          label="Show"
          value={status}
          onChange={setStatus}
          options={[
            { value: "open", label: "Open" },
            { value: "closed", label: "Settled" },
          ]}
        />
        <div className="mt-4">
          <Result query={query} what="the notes" height={300}>
            {(notes) =>
              notes.length === 0 ? (
                <Empty title={status === "open" ? "Nothing is open" : "Nothing is settled yet"}>
                  Open a signal, a part or an event to write about it.
                </Empty>
              ) : (
                <>
                  <p className="text-sm text-muted">{count(notes.length)} notes</p>
                  <NoteList notes={notes} showAbout />
                </>
              )
            }
          </Result>
        </div>
      </Section>
    </>
  );
}
