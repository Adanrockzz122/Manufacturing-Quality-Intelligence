import { useEffect, useEffectEvent } from "react";

import { count } from "../../lib/format";
import { Button } from "../../ui/Button";

interface Props {
  signal: string;
  /** The signals in the order of the table, after its filters. */
  queue: readonly string[];
  onSelect: (signal: string) => void;
}

/** Walks through the table without going back to it. J and K do the same, as in the queue. */
export function Stepper({ signal, queue, onSelect }: Props) {
  const at = queue.indexOf(signal);
  const step = (by: number) => {
    const next = queue[at === -1 ? 0 : at + by];
    if (next) onSelect(next);
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const by = { j: 1, k: -1 }[event.key.toLowerCase()];
    const typing =
      event.target instanceof HTMLElement &&
      event.target.closest("input, select, textarea, [role=dialog]");
    if (!by || typing || event.ctrlKey || event.metaKey || event.altKey) return;
    step(by);
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      onKey(event);
    };
    document.addEventListener("keydown", listen);
    return () => {
      document.removeEventListener("keydown", listen);
    };
  }, []);

  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 text-sm print:hidden">
      <Button
        disabled={at <= 0}
        onClick={() => {
          step(-1);
        }}
      >
        Previous
      </Button>
      <Button
        disabled={queue.length === 0 || at === queue.length - 1}
        onClick={() => {
          step(1);
        }}
      >
        Next
      </Button>
      <p className="text-muted" role="status">
        {at === -1
          ? "Not among the signals listed below"
          : `${count(at + 1)} of ${count(queue.length)} in the table below`}
        <span className="hidden lg:inline">
          . <kbd className="font-sans font-medium text-ink">J</kbd> and{" "}
          <kbd className="font-sans font-medium text-ink">K</kbd> step through them
        </span>
      </p>
    </div>
  );
}
