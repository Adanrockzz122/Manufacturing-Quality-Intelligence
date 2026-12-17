"""Which signals add little, because others already carry their information.

For each strictness, one signal stands for each family. The rest are judged on the later 30% of
parts, which did not shape the families: how closely their stand-in follows them there, and how
many of their dated changes the stand-in shows too.
"""

from typing import Any

import numpy as np
import pandas as pd

from mqi.analytics.families import cluster_signals, rank_correlation
from mqi.analytics.signals import varying_signals
from mqi.data.periods import time_blocks

STRICTNESS = (0.99, 0.95, 0.9, 0.8, 0.7, 0.6)
EARLIER = 0.7
NEAR = 28


def reduction(parts: pd.DataFrame, onsets: dict[str, list[dict[str, Any]]]) -> dict[str, Any]:
    varying = varying_signals(parts)
    cut = int(EARLIER * len(parts))
    earlier, later = parts.iloc[:cut], parts.iloc[cut:]
    correlation = rank_correlation(earlier[varying], time_blocks(cut))
    later_ranks = later[varying].rank(pct=True)
    part_of = {s: i for i, s in enumerate(parts["part_id"].tolist())}
    dates = {
        signal: [part_of[c["part"]] for c in changes]
        for signal, changes in onsets.items()
        if signal in set(varying)
    }
    rows = []
    for strictness in STRICTNESS:
        labels = cluster_signals(correlation, strictness)
        kept, dropped = [], []
        for label in np.unique(labels):
            members = np.flatnonzero(labels == label)
            inside = correlation[np.ix_(members, members)]
            stand_in = members[int(inside.sum(axis=0).argmax())]
            kept.append(varying[stand_in])
            dropped += [(varying[m], varying[stand_in]) for m in members if m != stand_in]
        follows = [
            abs(float(later_ranks[a].corr(later_ranks[b], min_periods=30))) for a, b in dropped
        ]
        changes = caught = 0
        for signal, stand_in in dropped:
            for at in dates.get(signal, []):
                changes += 1
                caught += any(abs(at - other) <= NEAR for other in dates.get(stand_in, []))
        known = [f for f in follows if not np.isnan(f)]
        rows.append(
            {
                "strictness": strictness,
                "kept": len(kept),
                "dropped": len(dropped),
                "follows": float(np.median(known)) if known else None,
                "follows_low": float(np.quantile(known, 0.1)) if known else None,
                "changes": changes,
                "caught": caught,
            }
        )
    constant = [s for s in parts.columns if s.startswith("S") and s not in set(varying)]
    return {
        "signals": len(varying) + len(constant),
        "constant": len(constant),
        "varying": len(varying),
        "earlier_parts": cut,
        "rows": rows,
    }
