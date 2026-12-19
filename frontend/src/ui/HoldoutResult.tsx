import type { Caution } from "../api/client";
import { fixed } from "../lib/format";

/** Stands beside every risk score (D-013). Not dismissible, and never only a tooltip. */
export function HoldoutResult({ caution }: { caution: Caution }) {
  const { value, low, high } = caution.holdout_roc_auc;
  const at = (auc: number) => `${((auc - 0.3) / 0.7) * 100}%`;
  return (
    <aside
      aria-label="How far to trust these scores"
      className="grid gap-x-10 gap-y-4 border-t border-line pt-4 pb-6 md:grid-cols-[1fr_20rem]"
    >
      <p className="max-w-prose self-center">{caution.message}</p>
      <figure>
        <div className="relative h-6" aria-hidden="true">
          <span className="absolute inset-x-0 top-3 h-px bg-line" />
          <span className="absolute top-0 h-6 w-px bg-ink" style={{ left: at(0.5) }} />
          <span
            className="absolute top-2.5 h-1 bg-muted"
            style={{ left: at(low), right: `calc(100% - ${at(high)})` }}
          />
          <span
            className="absolute top-1 size-4 -translate-x-1/2 rounded-full border-2 border-surface bg-ink"
            style={{ left: at(value) }}
          />
        </div>
        <div className="relative h-4 text-xs text-muted" aria-hidden="true">
          <span className="absolute -translate-x-1/2" style={{ left: at(0.5) }}>
            0.5, chance
          </span>
          <span className="absolute right-0">1, perfect</span>
        </div>
        <figcaption className="mt-1 text-sm tabular-nums">
          ROC-AUC on later production: <strong className="font-semibold">{fixed(value, 3)}</strong>{" "}
          ({fixed(low, 3)} to {fixed(high, 3)})
        </figcaption>
      </figure>
    </aside>
  );
}
