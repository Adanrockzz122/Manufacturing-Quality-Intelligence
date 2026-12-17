"""What failed parts have in common: machines, batches, tools or shifts, at the same time.

Parts are compared only with others from the same period, because a machine and a week often go
together. A shared machine can still be a shared material: the table lists, it does not explain.
"""

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

from mqi.data.periods import time_blocks

MIN_PARTS = 20


def in_common(failed: np.ndarray, traces: pd.DataFrame) -> list[dict[str, Any]]:
    """Every value of every trace, against all other parts of its time. Strongest first."""
    blocks = time_blocks(len(failed))
    rows = []
    for column in traces:
        values = traces[column].astype("string").fillna("not recorded")
        for level, size in values.value_counts().items():
            if size < MIN_PARTS or size > len(failed) - MIN_PARTS:
                continue
            here = (values == level).to_numpy()
            odds, p = _mantel_haenszel(here, failed, blocks)
            rows.append(
                {
                    "trace": str(column),
                    "value": str(level),
                    "parts": int(size),
                    "failures": int(failed[here].sum()),
                    "rate": float(failed[here].mean()),
                    "rate_elsewhere": float(failed[~here].mean()),
                    "odds": odds,
                    "p": p,
                }
            )
    if rows:
        adjusted = stats.false_discovery_control([r["p"] for r in rows])
        for row, q in zip(rows, adjusted, strict=True):
            row["q"] = float(q)
    return sorted(rows, key=lambda r: float(r["p"]))


def _mantel_haenszel(
    here: np.ndarray, failed: np.ndarray, blocks: np.ndarray
) -> tuple[float | None, float]:
    """The odds ratio and test over periods. A period with only one side adds nothing."""
    top = bottom = observed = expected = variance = 0.0
    for block in np.unique(blocks):
        inside = blocks == block
        n = int(inside.sum())
        a = int((here & failed & inside).sum())
        row, column = int((here & inside).sum()), int((failed & inside).sum())
        b, c = row - a, column - a
        d = n - row - c
        if n < 2:
            continue
        top += a * d / n
        bottom += b * c / n
        observed += a
        expected += row * column / n
        variance += row * (n - row) * column * (n - column) / (n**2 * (n - 1))
    if variance == 0:
        return None, 1.0
    p = float(2 * stats.norm.sf(abs(observed - expected) / np.sqrt(variance)))
    return (top / bottom if bottom > 0 else None), min(1.0, p)
