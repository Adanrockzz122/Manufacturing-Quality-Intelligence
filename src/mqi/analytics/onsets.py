"""When did something change? Dates with a range, instead of the period a change falls in.

A series always has a "best" place to cut it in two. A cut is reported only if it separates
the series better than almost every reordering of its runs of neighbouring parts does, so that
the likeness of neighbours does not pass for a change.
"""

import os
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from scipy import stats

from mqi.data.columns import SIGNALS

RUN = 28
MIN_SIDE = 40
REDRAWS = 200
MAX_P = 0.01
MAX_CHANGES = 4
BOOTSTRAPS = 200


@dataclass(frozen=True)
class Change:
    """The first part after a change, as a position among all parts."""

    position: int
    low: int
    high: int
    p: float
    gradual: bool
    before: float
    after: float


def strengths(ranks: np.ndarray) -> np.ndarray:
    """How well each cut separates the two sides, for one series or for rows of them."""
    n = ranks.shape[-1]
    centred = ranks - ranks.mean(axis=-1, keepdims=True)
    left = np.arange(1, n)
    spread = centred.std(axis=-1, keepdims=True)
    size = np.abs(np.cumsum(centred, axis=-1)[..., :-1]) / np.sqrt(left * (n - left) / n)
    return np.asarray(np.divide(size, spread, out=np.zeros_like(size), where=spread > 0))


def best_cut(ranks: np.ndarray) -> tuple[int, float]:
    """The strongest cut that leaves at least MIN_SIDE values on each side."""
    inner = strengths(ranks)[MIN_SIDE - 1 : len(ranks) - MIN_SIDE]
    best = int(inner.argmax())
    return best + MIN_SIDE, float(inner[best])


def chance_of_cut(
    ranks: np.ndarray, strength: float, rng: np.random.Generator, redraws: int
) -> float:
    """How often the same runs in another order have a cut at least as strong."""
    n = len(ranks)
    runs = np.array_split(np.arange(n), max(2, round(n / RUN)))
    shuffled = np.empty((redraws, n))
    for row in shuffled:
        order = np.concatenate([runs[i] for i in rng.permutation(len(runs))])
        row[:] = ranks[order]
    strongest = strengths(shuffled)[:, MIN_SIDE - 1 : n - MIN_SIDE].max(axis=1)
    return float((1 + (strongest >= strength).sum()) / (1 + redraws))


def find_changes(
    values: np.ndarray, seed: int, redraws: int = REDRAWS, max_p: float = MAX_P
) -> list[Change]:
    """Every change that stands out, in time order. Missing values are skipped."""
    present = np.flatnonzero(~np.isnan(values))
    if len(present) < 2 * MIN_SIDE or np.ptp(values[present]) == 0:
        return []
    ranks = stats.rankdata(values[present])
    rng = np.random.default_rng(seed)
    cuts: dict[int, float] = {}
    waiting = [(0, len(ranks))]
    while waiting and len(cuts) < MAX_CHANGES:
        start, end = waiting.pop(0)
        if end - start < 2 * MIN_SIDE or np.ptp(ranks[start:end]) == 0:
            continue
        cut, strength = best_cut(ranks[start:end])
        p = chance_of_cut(ranks[start:end], strength, rng, redraws)
        if p <= max_p:
            cuts[start + cut] = p
            waiting += [(start, start + cut), (start + cut, end)]
    edges = [0, *sorted(cuts), len(ranks)]
    found = []
    for left, cut, right in zip(edges, edges[1:], edges[2:], strict=False):
        low, high = _range(ranks[left:right], cut - left, rng)
        observed = values[present]
        found.append(
            Change(
                position=int(present[cut]),
                low=int(present[left + low]),
                high=int(present[left + high]),
                p=cuts[cut],
                gradual=_gradual(ranks[left:right], cut - left),
                before=float(np.median(observed[left:cut])),
                after=float(np.median(observed[cut:right])),
            )
        )
    return found


def _range(ranks: np.ndarray, cut: int, rng: np.random.Generator) -> tuple[int, int]:
    """Where the cut would fall if each side's runs had come out differently."""
    n = len(ranks)
    runs_left = max(1, round(cut / RUN))
    runs_right = max(1, round((n - cut) / RUN))
    sides = (np.array_split(ranks[:cut], runs_left), np.array_split(ranks[cut:], runs_right))
    places = []
    for _ in range(BOOTSTRAPS):
        again = np.concatenate(
            [side[i] for side in sides for i in rng.integers(0, len(side), len(side))]
        )
        # Resampled runs differ in length. The boundary moves with them, so it is put back.
        boundary = round(len(again) * cut / n)
        inner = strengths(again)
        places.append(int(inner.argmax()) + 1 - boundary)
    low, high = np.quantile(places, [0.025, 0.975])
    return max(0, cut + int(low)), min(n - 1, cut + int(high))


def _gradual(ranks: np.ndarray, cut: int) -> bool:
    """Whether a straight line describes the stretch better than one step does."""
    order = np.arange(len(ranks))
    line = np.polyval(np.polyfit(order, ranks, 1), order)
    step = np.where(order < cut, ranks[:cut].mean(), ranks[cut:].mean())
    return bool(((ranks - line) ** 2).sum() < ((ranks - step) ** 2).sum())


def changes_in_readings(
    parts: pd.DataFrame, seed: int, signals: list[str] = SIGNALS, redraws: int = REDRAWS
) -> dict[str, list[Change]]:
    """Dated changes in the values of every signal that varies."""
    columns = parts[signals].to_numpy(dtype=float).T
    jobs = max(1, (os.cpu_count() or 1) // 2)
    results = Parallel(n_jobs=jobs if len(signals) > 50 else 1)(
        delayed(find_changes)(column, seed + number, redraws)
        for number, column in enumerate(columns)
    )
    return {signal: found for signal, found in zip(signals, results, strict=True) if found}


@dataclass(frozen=True)
class Plan:
    """Signals that are always measured, or left out, together."""

    signals: tuple[str, ...]
    missing: float
    changes: tuple[Change, ...]


def measuring_plans(
    parts: pd.DataFrame, seed: int, signals: list[str] = SIGNALS, redraws: int = REDRAWS
) -> list[Plan]:
    """Groups of signals with the same missing parts, and when each was measured more or less."""
    absent = parts[signals].isna()
    absent = absent.loc[:, absent.any() & ~absent.all()]
    groups: dict[bytes, list[str]] = {}
    for signal in absent:
        groups.setdefault(absent[signal].to_numpy().tobytes(), []).append(str(signal))
    plans = []
    for number, names in enumerate(sorted(groups.values(), key=len, reverse=True)):
        missing = absent[names[0]].to_numpy(dtype=float)
        changes = find_changes(missing, seed + 10_000 + number, redraws)
        shares = _shares(missing, changes)
        plans.append(Plan(tuple(names), float(missing.mean()), tuple(shares)))
    return plans


def _shares(missing: np.ndarray, changes: list[Change]) -> Iterator[Change]:
    """The median of zeros and ones says little, so a plan's levels are shares instead."""
    edges = [0, *(c.position for c in changes), len(missing)]
    for number, change in enumerate(changes, start=1):
        before = missing[edges[number - 1] : change.position].mean()
        after = missing[change.position : edges[number + 1]].mean()
        yield Change(
            change.position, change.low, change.high, change.p, change.gradual,
            float(before), float(after),
        )  # fmt: skip


def describe(change: Change, parts: pd.DataFrame) -> dict[str, Any]:
    """A change with part numbers and times in place of positions."""
    part = parts["part_id"].to_numpy()
    times = parts["tested_at"]
    return {
        "part": int(part[change.position]),
        "part_low": int(part[change.low]),
        "part_high": int(part[change.high]),
        "date": times.iloc[change.position].isoformat(),
        "date_low": times.iloc[change.low].isoformat(),
        "date_high": times.iloc[change.high].isoformat(),
        "p": change.p,
        "gradual": change.gradual,
        "before": change.before,
        "after": change.after,
    }
