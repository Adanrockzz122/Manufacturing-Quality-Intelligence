"""Classic mistakes, made on purpose on random numbers, with the correction beside each."""

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

from mqi.analytics.signals import compare_outcomes
from mqi.data.columns import FAILED
from mqi.data.periods import time_blocks

PARTS = 1200
SIGNALS = 590
DRIFTING = 60


def noise(seed: int) -> pd.DataFrame:
    """Signals that know nothing about failure. Some drift, and failures grow rarer, as on a
    real line. So some signals seem to know something."""
    rng = np.random.default_rng(seed)
    values = rng.normal(size=(PARTS, SIGNALS))
    trend = np.linspace(1, -1, PARTS)[:, None]
    values[:, :DRIFTING] += trend * rng.uniform(0.3, 1.5, DRIFTING) * rng.choice([-1, 1], DRIFTING)
    names = [f"S{i:03d}" for i in range(1, SIGNALS + 1)]
    table = pd.DataFrame(values, columns=names)
    table[FAILED] = rng.random(PARTS) < np.linspace(0.15, 0.02, PARTS)
    return table


def searching(seed: int) -> list[dict[str, Any]]:
    """Searching hundreds of signals, with one safeguard added at a time."""
    table = noise(seed)
    names = [str(c) for c in table if c != FAILED]
    plain = compare_outcomes(table, None, names)
    fair = compare_outcomes(table, time_blocks(PARTS), names)
    cut = int(0.7 * PARTS)
    best = str(plain.index[0])
    later = table[cut:].reset_index(drop=True)
    again = compare_outcomes(later, None, [best])
    return [
        {"safeguard": "none", "found": int((plain["p"] < 0.05).sum()), "of": len(plain)},
        {"safeguard": "tries", "found": int((plain["q"] < 0.05).sum()), "of": len(plain)},
        {"safeguard": "calendar", "found": int((fair["q"] < 0.05).sum()), "of": len(fair)},
        {
            "safeguard": "later",
            "signal": best,
            "before": float(compare_outcomes(table[:cut], None, [best])["effect"].iloc[0]),
            "after": float(again["effect"].iloc[0]),
        },
    ]


def choosing_first(seed: int, keep: int = 20, folds: int = 5) -> dict[str, float]:
    """Choosing signals on all parts before testing, against choosing inside each fold.

    The score is the sum of the chosen signals, each turned the way it pointed.
    """
    rng = np.random.default_rng(seed)
    values = rng.normal(size=(400, SIGNALS))
    failed = np.zeros(400, dtype=bool)
    failed[rng.choice(400, 40, replace=False)] = True
    fold = rng.permutation(400) % folds

    def score(inside: bool) -> float:
        result = np.empty(400)
        for k in range(folds):
            train = fold != k
            seen = train if inside else np.ones(400, dtype=bool)
            gap = values[seen & failed].mean(axis=0) - values[seen & ~failed].mean(axis=0)
            chosen = np.argsort(-np.abs(gap))[:keep]
            result[~train] = values[~train][:, chosen] @ np.sign(gap[chosen])
        ranks = stats.rankdata(result)
        bad = failed.sum()
        return float((ranks[failed].sum() - bad * (bad + 1) / 2) / (bad * (400 - bad)))

    return {"outside": score(inside=False), "inside": score(inside=True)}


def peeking(seed: int, models: int = 20, failures: int = 24, parts: int = 392) -> dict[str, Any]:
    """Scoring many useless models on one final test, and reporting the best."""
    rng = np.random.default_rng(seed)
    failed = np.zeros(parts, dtype=bool)
    failed[:failures] = True
    ranks = stats.rankdata(rng.normal(size=(models, parts)), axis=1)
    sums = ranks[:, failed].sum(axis=1) - failures * (failures + 1) / 2
    scores = sums / (failures * (parts - failures))
    return {"scores": sorted((float(s) for s in scores), reverse=True), "first": float(scores[0])}


def lesson(seed: int) -> dict[str, Any]:
    return {
        "seed": seed,
        "searching": searching(seed),
        "choosing": choosing_first(seed),
        "peeking": peeking(seed),
    }
