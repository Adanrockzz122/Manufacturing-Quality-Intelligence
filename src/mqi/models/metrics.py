"""Measures for rare failures, each with an interval.

Scores and decisions have one row per repeat and one column per part. Repeats score the
same parts again, so they are not extra evidence: a measure is averaged over repeats, and
the interval comes from resampling parts.
"""

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
from scipy import stats

BUDGETS = (0.10, 0.20)
Array = np.ndarray


@dataclass(frozen=True)
class Estimate:
    value: float
    low: float
    high: float

    def __str__(self) -> str:
        return f"{self.value:.3f} ({self.low:.3f} to {self.high:.3f})"


def roc_auc(failed: Array, score: Array) -> float:
    """Chance that a failed part scores higher than a passed one."""
    n_failed = int(failed.sum())
    ranks = stats.rankdata(score)
    wins = ranks[failed].sum() - n_failed * (n_failed + 1) / 2
    return float(wins / (n_failed * (len(failed) - n_failed)))


def roc_auc_within(failed: Array, score: Array, periods: Array) -> float:
    """ROC-AUC comparing parts only with others from the same period.

    Knowing when a part was made earns almost nothing here. Periods with one outcome
    offer no comparison and are left out.
    """
    wins = pairs = 0.0
    for period in np.unique(periods):
        chosen = periods == period
        n_failed = int(failed[chosen].sum())
        n_pairs = n_failed * (int(chosen.sum()) - n_failed)
        if n_pairs:
            wins += n_pairs * roc_auc(failed[chosen], score[chosen])
            pairs += n_pairs
    return wins / pairs if pairs else 0.5


def pr_auc(failed: Array, score: Array) -> float:
    """Average precision. A model with no skill scores the failure rate."""
    order = np.argsort(-score, kind="stable")
    ranked = score[order]
    last_of_tie = np.append(ranked[1:] != ranked[:-1], True)
    found = np.cumsum(failed[order])[last_of_tie]
    flagged = np.flatnonzero(last_of_tie) + 1
    gained = np.diff(found, prepend=0)
    return float((gained * found / flagged).sum() / failed.sum())


def brier(failed: Array, score: Array) -> float:
    """Mean squared error of the predicted probability. Lower is better."""
    return float(np.mean((score - failed) ** 2))


def recall_at(budget: float) -> Callable[[Array, Array], float]:
    """Share of failures found by inspecting the riskiest parts, up to the budget.

    When the budget ends among tied parts, the expected result of choosing between them
    at random is used, so a model that scores everything alike gets exactly the budget.
    """

    def recall(failed: Array, score: Array) -> float:
        capacity = budget * len(score)
        cutoff = np.sort(score)[::-1][min(int(capacity), len(score) - 1)]
        above, tied = score > cutoff, score == cutoff
        share_of_tied = (capacity - above.sum()) / tied.sum()
        return float((failed[above].sum() + share_of_tied * failed[tied].sum()) / failed.sum())

    return recall


def mcc(failed: Array, flagged: Array) -> float:
    """Matthews correlation: 1 is perfect, 0 is no better than chance."""
    tp, fp = float((flagged & failed).sum()), float((flagged & ~failed).sum())
    fn, tn = float((~flagged & failed).sum()), float((~flagged & ~failed).sum())
    product = (tp + fp) * (tp + fn) * (tn + fp) * (tn + fn)
    return 0.0 if product == 0 else (tp * tn - fp * fn) / float(np.sqrt(product))


def balanced_error(failed: Array, flagged: Array) -> float:
    """Average of the error rates for failed and passed parts. 0.5 is chance."""
    return float((1 - flagged[failed].mean() + flagged[~failed].mean()) / 2)


SCORE_METRICS: dict[str, Callable[[Array, Array], float]] = {
    "pr_auc": pr_auc,
    "roc_auc": roc_auc,
    "brier": brier,
    **{f"recall_at_{budget:.0%}": recall_at(budget) for budget in BUDGETS},
}
DECISION_METRICS: dict[str, Callable[[Array, Array], float]] = {
    "mcc": mcc,
    "balanced_error": balanced_error,
}


def estimate_all(
    failed: Array,
    scores: Array,
    decisions: Array,
    periods: Array,
    *,
    resamples: int,
    seed: int,
) -> dict[str, Estimate]:
    """Every measure with a 95% bootstrap interval."""
    point = _measure(failed, scores, decisions, periods)
    rng = np.random.default_rng(seed)
    draws: dict[str, list[float]] = {name: [] for name in point}
    while len(draws["pr_auc"]) < resamples:
        chosen = rng.integers(0, len(failed), size=len(failed))
        if failed[chosen].all() or not failed[chosen].any():
            continue
        for name, value in _measure(
            failed[chosen], scores[:, chosen], decisions[:, chosen], periods[chosen]
        ).items():
            draws[name].append(value)
    return {
        name: Estimate(value, *(float(q) for q in np.quantile(draws[name], [0.025, 0.975])))
        for name, value in point.items()
    }


def _measure(failed: Array, scores: Array, decisions: Array, periods: Array) -> dict[str, float]:
    measured = {
        name: float(np.mean([metric(failed, row) for row in scores]))
        for name, metric in SCORE_METRICS.items()
    }
    within = [roc_auc_within(failed, row, periods) for row in scores]
    measured["roc_auc_within_periods"] = float(np.mean(within))
    measured |= {
        name: float(np.mean([metric(failed, row) for row in decisions]))
        for name, metric in DECISION_METRICS.items()
    }
    return measured


def compare_folds(first: Array, second: Array, test_to_train: float) -> Estimate:
    """Difference between two models scored on the same folds, with a 95% interval.

    Training sets overlap between folds, which makes ordinary intervals far too narrow.
    This uses the Nadeau-Bengio correction. test_to_train is the ratio of fold sizes.
    """
    difference = np.asarray(first) - np.asarray(second)
    n = len(difference)
    mean = float(difference.mean())
    error = np.sqrt((1 / n + test_to_train) * difference.var(ddof=1))
    half = float(stats.t.ppf(0.975, n - 1) * error)
    return Estimate(mean, mean - half, mean + half)
