import { useNavigate } from "@tanstack/react-router";
import { Dialog } from "radix-ui";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";

import { matchSignals } from "../features/search";
import { SearchIcon } from "../ui/icons";

const SHOWN = 8;

/** Opens any signal by name, from any screen. */
export function SignalSearch({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const id = useId();
  const all = matchSignals(text);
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
  const go = (signal: string | undefined) => {
    if (!signal) return;
    change(false);
    onNavigate?.();
    void navigate({ to: "/signals", search: { signal }, hash: "signal" });
  };

  let status = `${all.length} found`;
  if (text.trim() === "") status = "Names are column positions, from S001 to S590.";
  else if (all.length === 0) status = "No signal has that name.";
  else if (all.length > SHOWN)
    status = `First ${SHOWN} of ${all.length}. Keep typing to narrow them.`;

  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Trigger
        ref={trigger}
        className="flex h-8 w-full items-center gap-2 rounded-sm border border-control bg-surface px-2 text-sm text-muted hover:border-ink"
      >
        <SearchIcon />
        Find a signal
        <kbd className="ml-auto font-sans text-xs">Ctrl K</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[15vh] left-1/2 z-50 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 rounded-md border border-control bg-surface p-2"
        >
          <Dialog.Title className="sr-only">Find a signal</Dialog.Title>
          <input
            role="combobox"
            aria-label="Signal name or number"
            aria-expanded={found.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={found.length > 0 ? `${id}-${active}` : undefined}
            autoComplete="off"
            value={text}
            placeholder="S060, or just 60"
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
            <ul id={`${id}-list`} role="listbox" aria-label="Signals" className="mt-1 font-mono">
              {found.map((signal, index) => (
                <li
                  key={signal}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onPointerMove={() => {
                    setActive(index);
                  }}
                  onClick={() => {
                    go(signal);
                  }}
                  className="flex h-8 items-center rounded-xs px-2 aria-selected:bg-accent-soft"
                >
                  {signal}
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
