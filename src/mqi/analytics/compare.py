"""Compare any two stretches of production, and say how many shifts to expect anyway."""

import math
from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy import stats

from mqi.analytics.history import split_shift
from mqi.analytics.monitoring import MATERIAL_SHIFT, N_BINS, stability_index

RUN = 28
REDRAWS = 200
MIN_PARTS = 40


@dataclass(frozen=True)
class Expected:
    value: float
    low: float
    high: float


def compare(values: np.ndarray, reference: np.ndarray, now: np.ndarray) -> pd.DataFrame:
    """Every column of `values` in the rows `now`, against the rows `reference`.

    The same rule as the published shifts, with the kinds of change beside it.
    """
    before, after = values[reference], values[now]
    rows: list[tuple[float, float, float | None, bool, bool]] = []
    for column in range(values.shape[1]):
        old, new = before[:, column], after[:, column]
        if np.isnan(old).all():
            rows.append((np.nan, np.nan, None, False, False))
            continue
        index, p = stability_index(old, new)
        rows.append((index, p, *split_shift(old, new, values.shape[1])))
    table = pd.DataFrame(
        rows, columns=["index", "p", "readings_index", "readings_shifted", "measuring_changed"]
    )
    known = table["p"].notna()
    table["shifted"] = False
    if known.any():
        q = stats.false_discovery_control(table.loc[known, "p"])
        table.loc[known, "shifted"] = (table.loc[known, "index"] > MATERIAL_SHIFT) & (q < 0.05)
    table["missing_before"] = np.isnan(before).mean(axis=0)
    table["missing"] = np.isnan(after).mean(axis=0)
    return table


def expected_shifts(
    values: np.ndarray, reference: np.ndarray, now: np.ndarray, seed: int, redraws: int = REDRAWS
) -> Expected | None:
    """How many signals pass the limit when scattered runs of parts stand in for `now`.

    The published check cuts new bins for each redraw and takes minutes. Here the bins are
    fixed for all of them, which takes less than a second and gives close to the same count.
    """
    pool = np.sort(np.concatenate([reference, now]))
    runs = np.arange(len(pool)) // RUN
    wanted = round(len(now) / RUN)
    if wanted < 1 or math.comb(int(runs.max()) + 1, wanted) < REDRAWS:
        return None  # Too little history to scatter anything over.
    member, columns = _bins(values[pool])
    rng = np.random.default_rng(seed)
    drawn = np.zeros((redraws, len(pool)), dtype=np.float32)
    for row in drawn:
        row[np.isin(runs, rng.choice(runs.max() + 1, wanted, replace=False))] = 1
    current = drawn @ member
    past = member.sum(axis=0) - current
    counts = (_indices(past, current, columns) > MATERIAL_SHIFT).sum(axis=1)
    low, middle, high = np.quantile(counts, [0.025, 0.5, 0.975])
    return Expected(float(middle), float(low), float(high))


def _bins(values: np.ndarray) -> tuple[np.ndarray, int]:
    """One column for each signal and bin, with missing values in a bin of their own."""
    n, columns = values.shape
    width = N_BINS + 1
    member = np.zeros((n, columns * width), dtype=np.float32)
    for column in range(columns):
        x = values[:, column]
        present = ~np.isnan(x)
        if not present.any():
            continue
        edges = np.unique(np.quantile(x[present], np.linspace(0, 1, N_BINS + 1)[1:-1]))
        bins = np.where(present, np.searchsorted(edges, x, side="right"), N_BINS)
        member[np.arange(n), column * width + bins] = 1
    return member, columns


def _indices(before: np.ndarray, after: np.ndarray, columns: int) -> np.ndarray:
    p, q = (x.reshape(len(x), columns, -1).astype(float) for x in (before, after))
    used = (p + q) > 0
    size = used.sum(axis=2, keepdims=True)
    # A signal without any value has no bins in use, and adds nothing.
    p, q = ((x + 0.5) / (x.sum(axis=2, keepdims=True) + 0.5 * np.maximum(size, 1)) for x in (p, q))
    return np.asarray(np.where(used, (q - p) * np.log(q / p), 0).sum(axis=2))
