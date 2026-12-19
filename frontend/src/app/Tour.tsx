import { useNavigate } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";

import { Button } from "../ui/Button";
import { FOOT } from "./foot";

/** docs/DEMO.md, inside the product. Steps quote no figures, so they cannot go stale. */
export const STEPS = [
  {
    title: "What happened?",
    text: "Failures rose and fell over three months. The vertical lines show how sure each rate can be. Select a period to see what changed in it.",
    go: { to: "/overview", search: { period: 7 } },
  },
  {
    title: "How much moved?",
    text: "Each row is a period and each column a signal. Anything coloured had moved away from everything measured before. The process never settles.",
    go: { to: "/drift" },
  },
  {
    title: "Look closer",
    text: "Every dot is a part, and dark diamonds failed. Select a dot to open that part. Then read whether the difference between failed and passed parts lasted.",
    go: { to: "/signals", search: { signal: "S060", measure: "link" } },
  },
  {
    title: "The experiment that failed",
    text: "The model beat chance in development. On later production that could not be shown again, so every score in the product carries this result.",
    go: { to: "/model" },
  },
  {
    title: "What would it be worth?",
    text: "The costs here are made up. The useful number is what an inspection must achieve before it pays.",
    go: {
      to: "/simulator",
      search: { parts: 1000, rate: 6.6, inspect: 20, inspection: 2, found: 10, escaped: 110 },
    },
  },
] as const;

let step: number | null = null;
const listeners = new Set<() => void>();
const set = (next: number | null) => {
  step = next;
  for (const notify of listeners) notify();
};
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};
const useStep = () => useSyncExternalStore(subscribe, () => step);

function useGo() {
  const navigate = useNavigate();
  return (index: number) => {
    const next = STEPS[index];
    if (!next) return;
    set(index);
    void navigate(next.go);
  };
}

/** Starts only when asked. */
export function TourLink({ onNavigate }: { onNavigate?: () => void }) {
  const go = useGo();
  return (
    <button
      type="button"
      className={FOOT}
      onClick={() => {
        onNavigate?.();
        go(0);
      }}
    >
      Take the tour
    </button>
  );
}

export function Tour() {
  const at = useStep();
  const go = useGo();
  const current = at === null ? undefined : STEPS[at];
  if (at === null || !current) return null;
  return (
    <aside
      aria-label="Tour"
      className="fixed right-4 bottom-4 z-20 animate-enter w-[min(22rem,calc(100vw-2rem))] rounded-md border border-control bg-surface p-4 shadow-lg print:hidden"
    >
      <div role="status">
        <p className="text-xs text-muted">
          {at + 1} of {STEPS.length}
        </p>
        <p className="mt-1 font-medium">{current.title}</p>
        <p className="mt-1 text-sm">{current.text}</p>
      </div>
      <div className="mt-3 flex gap-2">
        <Button
          disabled={at === 0}
          onClick={() => {
            go(at - 1);
          }}
        >
          Back
        </Button>
        {at < STEPS.length - 1 && (
          <Button
            look="primary"
            onClick={() => {
              go(at + 1);
            }}
          >
            Next
          </Button>
        )}
        <Button
          className="ml-auto"
          onClick={() => {
            set(null);
          }}
        >
          End tour
        </Button>
      </div>
    </aside>
  );
}
