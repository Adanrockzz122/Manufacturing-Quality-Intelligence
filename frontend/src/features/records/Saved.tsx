import { useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Dialog } from "radix-ui";
import { useState } from "react";

import { inside } from "../../lib/address";
import type { Record as Row, Workspace } from "../../api/client";
import { recordsOptions } from "../../api/client/@tanstack/react-query.gen";
import { count } from "../../lib/format";
import { FOOT } from "../../app/foot";
import { Button } from "../../ui/Button";
import { SelectField } from "../../ui/filters";
import { Close } from "../../ui/icons";
import { LINK } from "../../ui/link";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { Empty } from "../../ui/states";
import { whenOf } from "./about";
import { toChange, useRecords } from "./Notes";
import { Problem } from "../../ui/Problem";
import { TextField } from "../../ui/field";
import { tell } from "../../ui/notice";
import { Remove } from "../../ui/Remove";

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
      <Problem className="">{problem}</Problem>
      <Section title="Workspaces">
        <Result query={workspaces} what="the workspaces" height={[75, 95]}>
          {(rows) =>
            rows.length === 0 ? (
              <Empty title="Nothing saved yet">
                Open any screen, set its filters, and choose &ldquo;Save this view&rdquo; at the
                foot of the menu.{" "}
                <Link to="/signals" className={LINK}>
                  Start with the signals
                </Link>
                .
              </Empty>
            ) : (
              <ul className="max-w-3xl">
                {rows.map((row) => (
                  <li key={row.id} className="border-t border-line py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <h3 className="font-medium">{row.title}</h3>
                      <Remove
                        what={row.title}
                        onConfirm={() => {
                          remove.mutate(
                            { path: { record_id: row.id } },
                            {
                              onSuccess: () => {
                                tell(`${row.title} deleted`);
                              },
                            },
                          );
                        }}
                      >
                        The workspace and its list of views go for good. The screens themselves
                        stay.
                      </Remove>
                    </div>
                    <p className="text-xs text-muted">
                      {count(viewsOf(row).length)} {viewsOf(row).length === 1 ? "view" : "views"}.{" "}
                      {whenOf(row)}
                    </p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5">
                      {viewsOf(row).map((view, index) => (
                        <li key={`${view.address}-${index}`}>
                          <a href={inside(view.address)} className={LINK}>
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
        <Result query={stretches} what="the stretches" height={[75, 95]}>
          {(rows) =>
            rows.length === 0 ? (
              <div className="mt-5">
                <Empty title="No stretch accepted yet">
                  A stretch named here can be compared with, or used to learn control limits.
                </Empty>
              </div>
            ) : (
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
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                        <a
                          href={inside(
                            `/compare?reference=range&refFrom=${row.content.first}&refTo=${row.content.last}`,
                          )}
                          className={LINK}
                        >
                          Compare with it
                        </a>
                        <a
                          href={inside(`/charts?from=${row.content.first}&to=${row.content.last}`)}
                          className={LINK}
                        >
                          Learn control limits from it
                        </a>
                        <Remove
                          what={row.title}
                          onConfirm={() => {
                            remove.mutate(
                              { path: { record_id: row.id } },
                              {
                                onSuccess: () => {
                                  tell(`${row.title} deleted`);
                                },
                              },
                            );
                          }}
                        >
                          The stretch is no longer offered as normal. Nothing else changes.
                        </Remove>
                      </div>
                    </li>
                  ) : null,
                )}
              </ul>
            )
          }
        </Result>
      </Section>
    </>
  );
}

function StretchForm() {
  const { write, problem } = useRecords();
  const [title, setTitle] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [reason, setReason] = useState("");
  const whole = (text: string) => /^\d+$/.test(text) && Number(text) > 0;
  const backwards = whole(first) && whole(last) && Number(last) <= Number(first);
  const needs =
    (!title.trim() && "Give it a name.") ||
    (!(whole(first) && whole(last)) && "Say where it starts and ends.") ||
    (backwards && "It must end after it starts.");
  const fields = [
    { label: "Name", value: title, set: setTitle, wide: "w-56", part: false },
    { label: "From part", value: first, set: setFirst, wide: "w-32", part: true },
    { label: "To part", value: last, set: setLast, wide: "w-32", part: true },
    { label: "Why it counts as normal", value: reason, set: setReason, wide: "w-80", part: false },
  ];
  return (
    <form
      className="flex flex-wrap items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (needs) return;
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
              tell("Stretch accepted as normal");
            },
          },
        );
      }}
    >
      {fields.map(({ label, value, set, wide, part }) => (
        <TextField
          key={label}
          label={label}
          className={wide}
          maxLength={300}
          inputMode={part ? "numeric" : undefined}
          value={value}
          onChange={set}
          problem={
            part && value !== "" && !whole(value)
              ? "Use a part number."
              : label === "To part" && backwards && "Before its start."
          }
        />
      ))}
      <div className="w-full">
        <Button type="submit" busy={write.isPending} needs={needs}>
          Accept as normal
        </Button>
        <Problem>{problem}</Problem>
      </div>
    </form>
  );
}

const NEW = "new";

/** Adds the current address, with its filters, to a workspace. */
export function SaveView({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={FOOT}>Save this view</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim z-40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="dialog fixed top-1/4 left-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 rounded-md border border-line bg-surface p-6"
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
        const done = {
          onSuccess: () => {
            tell("View saved");
            onDone();
          },
        };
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
      <TextField
        label="Name of the view"
        className="w-full"
        maxLength={300}
        value={title}
        onChange={setTitle}
      />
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
        <TextField
          label="Name of the workspace"
          className="w-full"
          maxLength={300}
          value={name}
          onChange={setName}
        />
      )}
      <Problem className="">{problem}</Problem>
      <Button
        type="submit"
        look="primary"
        busy={write.isPending || change.isPending}
        needs={title.trim() ? !ready && "Name the workspace." : "Name the view."}
      >
        Save
      </Button>
    </form>
  );
}
