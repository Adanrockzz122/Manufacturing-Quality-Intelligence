"""Watch all families of signals at once, with limits that hold on parts never used to set them.

The textbook chart fits its limits on the same parts it learned from. With more signals than
parts it then rings for every new one. Here each limit comes from parts that were left out while
learning, in whole runs, because neighbours are alike.
"""

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from sklearn.covariance import LedoitWolf

from mqi.data.columns import PART_ID, TESTED_AT

REFERENCE = 392
RUN = 14
FOLDS = 7
RATE = 0.01
TOP = 5


@dataclass(frozen=True)
class Learned:
    """What is usual for every family, and for their combinations."""

    level: np.ndarray
    spread: np.ndarray
    precision: np.ndarray

    def standard(self, values: np.ndarray) -> np.ndarray:
        """Distances from usual. A missing reading counts as usual, and extremes are capped."""
        z = (values - self.level) / self.spread
        return np.asarray(np.clip(np.nan_to_num(z, nan=0.0), -6, 6))

    def distance(self, values: np.ndarray) -> np.ndarray:
        z = self.standard(values)
        return np.asarray(np.einsum("ij,jk,ik->i", z, self.precision, z))

    def contributions(self, values: np.ndarray) -> np.ndarray:
        """How much of each part's distance belongs to each family. They add up to it."""
        z = self.standard(values)
        return np.asarray(z * (z @ self.precision))


def learn(values: np.ndarray) -> Learned:
    """Shrinking the covariance keeps it usable with fewer parts than signals."""
    low, level, high = np.nanquantile(values, [0.25, 0.5, 0.75], axis=0)
    spread = (high - low) / 1.349
    first = Learned(level, np.where(spread > 0, spread, np.inf), np.eye(values.shape[1]))
    model = LedoitWolf().fit(first.standard(values))
    return Learned(level, first.spread, np.asarray(model.precision_))


def left_out_distances(values: np.ndarray) -> np.ndarray:
    """Each part's distance from what the other runs of parts show as usual."""
    fold = (np.arange(len(values)) // RUN) % FOLDS
    result = np.empty(len(values))
    for k in range(FOLDS):
        result[fold == k] = learn(values[fold != k]).distance(values[fold == k])
    return result


def limit_from(distances: np.ndarray, rate: float = RATE) -> float:
    """The distance passed by the wanted share of left-out parts, rounded to the safe side."""
    rank = min(len(distances), int(np.ceil((1 - rate) * (len(distances) + 1))))
    return float(np.sort(distances)[rank - 1])


def check_on_unseen(
    values: np.ndarray, seed: int, rate: float = RATE, rounds: int = 8
) -> dict[str, float]:
    """False alarms on parts scattered over the same stretch, for both ways of setting limits."""
    rng = np.random.default_rng(seed)
    runs = np.arange(len(values)) // RUN
    textbook, honest = [], []
    for _ in range(rounds):
        unseen = np.isin(runs, rng.choice(runs.max() + 1, (runs.max() + 1) // 4, replace=False))
        seen = values[~unseen]
        learned = learn(seen)
        new = learned.distance(values[unseen])
        honest.append((new > limit_from(left_out_distances(seen), rate)).mean())
        textbook.append(_residual_alarms(seen, values[unseen], rate))
    return {"textbook": float(np.mean(textbook)), "honest": float(np.mean(honest))}


def _residual_alarms(seen: np.ndarray, new: np.ndarray, rate: float) -> float:
    """The usual residual chart: components for 80% of the variation, limit from the same parts."""
    learned = learn(seen)
    z = learned.standard(seen)
    centre = z.mean(axis=0)
    _, size, axes = np.linalg.svd(z - centre, full_matrices=False)
    kept = int(np.searchsorted(np.cumsum(size**2) / (size**2).sum(), 0.8)) + 1

    def residual(x: np.ndarray) -> np.ndarray:
        moved = x - centre
        return np.asarray(((moved - moved @ axes[:kept].T @ axes[:kept]) ** 2).sum(axis=1))

    limit = np.quantile(residual(z), 1 - rate)
    return float((residual(learned.standard(new)) > limit).mean())


def monitor(parts: pd.DataFrame, stand_ins: list[str], seed: int) -> dict[str, Any]:
    """The whole record against its first parts, and against the parts just before each run."""
    values = parts[stand_ins].to_numpy(dtype=float)
    n = len(values)
    reference = min(REFERENCE, n // 4)
    known = np.isfinite(values[:reference]).mean(axis=0) > 0.5
    spreads = np.nanquantile(values[:reference, known], [0.25, 0.75], axis=0)
    varies = np.flatnonzero(known)[spreads[1] > spreads[0]]
    used = values[:, varies]
    names = [stand_ins[i] for i in varies]

    learned = learn(used[:reference])
    limit = limit_from(left_out_distances(used[:reference]))
    fixed = learned.distance(used) / limit
    fixed[:reference] = left_out_distances(used[:reference]) / limit

    moving = np.full(n, np.nan)
    step = 4 * RUN
    for start in range(reference, n, step):
        before = used[start - reference : start]
        ready = np.isfinite(before).sum(axis=0) >= 30
        now = used[start : start + step][:, ready]
        usual = learn(before[:, ready])
        moving[start : start + step] = usual.distance(now) / limit_from(
            left_out_distances(before[:, ready])
        )

    shares = learned.contributions(used)
    numbers, times = parts[PART_ID].to_numpy(), parts[TESTED_AT]
    furthest = np.argsort(-np.nan_to_num(moving))[:20]
    return {
        "families": len(names),
        "reference": reference,
        "rate": RATE,
        "false_alarms": check_on_unseen(used[:reference], seed),
        "points": [
            {
                "part": int(numbers[i]),
                "date": times.iloc[i].isoformat(),
                "fixed": round(float(fixed[i]), 4),
                "moving": None if np.isnan(moving[i]) else round(float(moving[i]), 4),
            }
            for i in range(n)
        ],
        "furthest": [
            {
                "part": int(numbers[i]),
                "date": times.iloc[i].isoformat(),
                "distance": float(moving[i]),
                "families": [
                    {"signal": names[j], "share": float(shares[i, j] / shares[i].sum())}
                    for j in np.argsort(-shares[i])[:TOP]
                ],
            }
            for i in furthest
            if not np.isnan(moving[i])
        ],
    }
