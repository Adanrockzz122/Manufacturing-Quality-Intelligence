import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Dialog } from "radix-ui";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";

import { recordsOptions } from "../api/client/@tanstack/react-query.gen";
import { SearchIcon } from "../ui/icons";
import { lookUp, type Found } from "./lookup";

const SHOWN = 8;

/** Opens anything by name, from any screen. */
export function Palette({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const id = useId();
  const records = useQuery({ ...recordsOptions({ query: {} }), enabled: open, retry: false }).data;
  const saved = (records ?? []).map(({ id: number, title, kind }): Found => {
    const address =
      kind === "case"
        ? `/cases/${number}`
        : kind === "edition"
          ? `/reports/${number}`
          : kind === "note"
            ? "/notes"
            : "/saved";
    return { key: `record ${number}`, title, kind, address };
  });
  const all = lookUp(text, saved);
  const found = all.slice(0, SHOWN);

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey)) return;
    // Wide screens have one copy and the phone menu another. Only the visible one answers.
    if (!trigger.current?.checkVisibility()) return;
    event.preventDefault();
    setOpen(true);
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      onShortcut(event);
    };
    document.addEventListener("keydown", listen);
    return () => {
      document.removeEventListener("keydown", listen);
    };
  }, []);

  const change = (next: boolean) => {
    setOpen(next);
    setText("");
    setActive(0);
  };
  const go = (chosen: Found | undefined) => {
    if (!chosen) return;
    change(false);
    onNavigate?.();
    router.history.push(chosen.address);
  };

  let status = `${all.length} found`;
  if (text.trim() === "") status = "A signal, a part, a period, a screen, or something you saved.";
  else if (all.length === 0) status = "Nothing has that name.";
  else if (all.length > SHOWN)
    status = `First ${SHOWN} of ${all.length}. Keep typing to narrow them.`;

  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Trigger
        ref={trigger}
        className="flex h-8 w-full items-center gap-2 rounded-sm border border-control bg-surface px-2 text-sm text-muted hover:border-ink"
      >
        <SearchIcon />
        Find anything
        <kbd className="ml-auto font-sans text-xs">Ctrl K</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[15vh] left-1/2 z-50 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 rounded-md border border-control bg-surface p-2"
        >
          <Dialog.Title className="sr-only">Find anything</Dialog.Title>
          <input
            role="combobox"
            aria-label="Name or number"
            aria-expanded={found.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={found.length > 0 ? `${id}-${active}` : undefined}
            autoComplete="off"
            value={text}
            placeholder="S060, part 1400, period 7, drift"
            onChange={(event) => {
              setText(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown")
                setActive(Math.max(0, Math.min(active + 1, found.length - 1)));
              else if (event.key === "ArrowUp") setActive(Math.max(active - 1, 0));
              else if (event.key === "Enter") go(found[active]);
              else return;
              event.preventDefault();
            }}
            className="h-9 w-full rounded-sm px-2 placeholder:text-muted"
          />
          {found.length > 0 && (
            <ul id={`${id}-list`} role="listbox" aria-label="Found" className="mt-1">
              {found.map((item, index) => (
                <li
                  key={item.key}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onPointerMove={() => {
                    setActive(index);
                  }}
                  onClick={() => {
                    go(item);
                  }}
                  className="flex h-8 items-center justify-between gap-4 rounded-xs px-2 aria-selected:bg-accent-soft"
                >
                  <span className={`truncate ${item.kind === "signal" ? "font-mono" : ""}`}>
                    {item.title}
                  </span>
                  <span className="text-xs text-muted">{item.kind}</span>
                </li>
              ))}
            </ul>
          )}
          <p role="status" className="px-2 py-1 text-xs text-muted">
            {status}
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
