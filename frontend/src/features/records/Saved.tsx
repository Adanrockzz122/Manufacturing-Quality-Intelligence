import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Dialog } from "radix-ui";
import { useId, useState } from "react";

import type { Record as Row, Workspace } from "../../api/client";
import { recordsOptions } from "../../api/client/@tanstack/react-query.gen";
import { count } from "../../lib/format";
import { Button } from "../../ui/Button";
import { SelectField } from "../../ui/filters";
import { Close } from "../../ui/icons";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { Empty } from "../../ui/states";
import { whenOf } from "./about";
import { toChange, useRecords } from "./Notes";

const viewsOf = (row: Row): Workspace["views"] =>
  row.content.kind === "workspace" ? row.content.views : [];

export function SavedViews() {
  const workspaces = useQuery(recordsOptions({ query: { kind: "workspace" } }));
  const stretches = useQuery(recordsOptions({ query: { kind: "stretch" } }));
  const { change, remove, problem } = useRecords();
  return (
    <>
      <PageHeader title="Saved views">
        Sets of screens to come back to, with their filters, and stretches of production that
        someone accepted as normal.
      </PageHeader>
      <p role="alert" className="text-sm font-medium">
        {problem}
      </p>
      <Section title="Workspaces">
        <Result query={workspaces} what="the workspaces" height={240}>
          {(rows) =>
            rows.length === 0 ? (
              <Empty title="Nothing saved yet">
                Use &ldquo;Save this view&rdquo; in the side rail on any screen.
              </Empty>
            ) : (
              <ul className="max-w-3xl">
                {rows.map((row) => (
                  <li key={row.id} className="border-t border-line py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <h3 className="font-medium">{row.title}</h3>
                      <Button
                        aria-label={`Remove ${row.title}`}
                        onClick={() => {
                          remove.mutate({ path: { record_id: row.id } });
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                    <p className="text-xs text-muted">
                      {count(viewsOf(row).length)} views. {whenOf(row)}
                    </p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5">
                      {viewsOf(row).map((view, index) => (
                        <li key={`${view.address}-${index}`}>
                          <a href={view.address} className={LINK}>
                            {view.title}
                          </a>{" "}
                          <button
                            type="button"
                            className="text-sm text-muted underline underline-offset-2 hover:text-ink"
                            aria-label={`Take ${view.title} out of ${row.title}`}
                            onClick={() => {
                              const body = toChange(row);
                              change.mutate({
                                path: { record_id: row.id },
                                body: {
                                  ...body,
                                  content: {
                                    kind: "workspace",
                                    views: viewsOf(row).filter((_, i) => i !== index),
                                  },
                                },
                              });
                            }}
                          >
                            take out
                          </button>
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            )
          }
        </Result>
      </Section>
      <Section title="Stretches accepted as normal">
        <StretchForm />
        <Result query={stretches} what="the stretches" height={120}>
          {(rows) => (
            <ul className="mt-4 max-w-3xl">
              {rows.map((row) =>
                row.content.kind === "stretch" ? (
                  <li key={row.id} className="border-t border-line py-3">
                    <p className="font-medium">
                      {row.title}: parts {count(row.content.first)} to {count(row.content.last)}
                    </p>
                    <p className="max-w-prose text-sm text-muted">
                      {row.content.reason} {whenOf(row)}
                    </p>
                    <p className="mt-1 flex items-center gap-3 text-sm">
                      <a
                        href={`/compare?reference=range&refFrom=${row.content.first}&refTo=${row.content.last}`}
                        className={LINK}
                      >
                        Compare with it
                      </a>
                      <a
                        href={`/charts?from=${row.content.first}&to=${row.content.last}`}
                        className={LINK}
                      >
                        Learn control limits from it
                      </a>
                      <Button
                        aria-label={`Remove ${row.title}`}
                        onClick={() => {
                          remove.mutate({ path: { record_id: row.id } });
                        }}
                      >
                        Remove
                      </Button>
                    </p>
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </Result>
      </Section>
    </>
  );
}

function StretchForm() {
  const id = useId();
  const { write, problem } = useRecords();
  const [title, setTitle] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [reason, setReason] = useState("");
  const ready =
    title.trim() !== "" &&
    /^\d+$/.test(first) &&
    /^\d+$/.test(last) &&
    Number(last) > Number(first);
  const fields = [
    { label: "Name", value: title, set: setTitle, wide: "w-56" },
    { label: "From part", value: first, set: setFirst, wide: "w-24" },
    { label: "To part", value: last, set: setLast, wide: "w-24" },
    { label: "Why it counts as normal", value: reason, set: setReason, wide: "w-80" },
  ];
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        write.mutate(
          {
            body: {
              title: title.trim(),
              status: "open",
              content: { kind: "stretch", first: Number(first), last: Number(last), reason },
            },
          },
          {
            onSuccess: () => {
              for (const field of fields) field.set("");
            },
          },
        );
      }}
    >
      {fields.map(({ label, value, set, wide }) => (
        <div key={label} className={`max-w-full ${wide}`}>
          <label htmlFor={`${id}-${label}`} className="mb-1 block text-xs text-muted">
            {label}
          </label>
          <input
            id={`${id}-${label}`}
            value={value}
            maxLength={300}
            onChange={(event) => {
              set(event.target.value);
            }}
            className="h-8 w-full rounded-sm border border-control bg-surface px-2 text-sm"
          />
        </div>
      ))}
      <Button type="submit" disabled={!ready || write.isPending}>
        Accept as normal
      </Button>
      <p role="alert" className="text-sm font-medium">
        {problem}
      </p>
    </form>
  );
}

const NEW = "new";

/** Adds the current address, with its filters, to a workspace. */
export function SaveView({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="block text-left text-sm text-muted hover:text-ink">
        Save this view
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/4 left-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 rounded-md border border-line bg-surface p-6"
        >
          <div className="mb-4 flex items-start justify-between">
            <Dialog.Title className="text-lg font-semibold">Save this view</Dialog.Title>
            <Dialog.Close aria-label="Close" className="-m-1 p-1 text-muted hover:text-ink">
              <Close />
            </Dialog.Close>
          </div>
          <SaveForm
            onDone={() => {
              setOpen(false);
              onNavigate?.();
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SaveForm({ onDone }: { onDone: () => void }) {
  const id = useId();
  const router = useRouter();
  const rows = useQuery(recordsOptions({ query: { kind: "workspace" } })).data ?? [];
  const { write, change, problem } = useRecords();
  const [title, setTitle] = useState(
    () => document.querySelector("main h1")?.textContent ?? "This screen",
  );
  const [target, setTarget] = useState(NEW);
  const [name, setName] = useState("");
  const row = rows.find((r) => String(r.id) === target);
  const ready = title.trim() !== "" && (row !== undefined || name.trim() !== "");
  const input = "h-8 w-full rounded-sm border border-control bg-bg px-2 text-sm";
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        const { pathname, searchStr, hash } = router.state.location;
        const view = {
          title: title.trim(),
          address: pathname + searchStr + (hash ? `#${hash}` : ""),
        };
        const done = { onSuccess: onDone };
        if (row) {
          const content = { kind: "workspace" as const, views: [...viewsOf(row), view] };
          change.mutate({ path: { record_id: row.id }, body: { ...toChange(row), content } }, done);
        } else {
          write.mutate(
            {
              body: {
                title: name.trim(),
                status: "open",
                content: { kind: "workspace", views: [view] },
              },
            },
            done,
          );
        }
      }}
    >
      <div>
        <label htmlFor={`${id}-title`} className="mb-1 block text-xs text-muted">
          Name of the view
        </label>
        <input
          id={`${id}-title`}
          value={title}
          maxLength={300}
          className={input}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
      </div>
      {rows.length > 0 && (
        <SelectField
          label="Put it in"
          value={target}
          onChange={setTarget}
          options={[
            { value: NEW, label: "A new workspace" },
            ...rows.map((r) => ({ value: String(r.id), label: r.title })),
          ]}
        />
      )}
      {!row && (
        <div>
          <label htmlFor={`${id}-name`} className="mb-1 block text-xs text-muted">
            Name of the workspace
          </label>
          <input
            id={`${id}-name`}
            value={name}
            maxLength={300}
            className={input}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </div>
      )}
      <p role="alert" className="text-sm font-medium">
        {problem}
      </p>
      <Button type="submit" look="primary" disabled={!ready || write.isPending || change.isPending}>
        Save
      </Button>
    </form>
  );
}
