import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";

/** A dashed edge always means "not real data", in print as well. */
export function NotReal({ kind }: { kind: "Synthetic" | "Simulated" }) {
  return (
    <span className="rounded-xs border border-dashed border-ink px-1.5 text-xs font-medium whitespace-nowrap">
      {kind}
    </span>
  );
}

export function Experimental() {
  return (
    <span className="rounded-xs border border-control px-1.5 text-xs font-medium whitespace-nowrap text-muted">
      Experimental
    </span>
  );
}

/** A word that needs one sentence of explanation. */
export function Term({ children, meaning }: { children: ReactNode; meaning: string }) {
  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            className="cursor-help underline decoration-control decoration-dotted underline-offset-4"
          >
            {children}
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            sideOffset={6}
            collisionPadding={12}
            className="menu z-30 max-w-72 rounded-sm bg-ink px-3 py-2 text-sm text-bg"
          >
            {meaning}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
