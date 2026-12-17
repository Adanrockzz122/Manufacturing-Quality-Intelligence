"""Run a model through a set of splits and measure it."""

from dataclasses import dataclass

import numpy as np
from joblib import Parallel, delayed
from sklearn.base import BaseEstimator, clone
from sklearn.model_selection import StratifiedKFold, cross_val_predict

from mqi.data.periods import time_blocks
from mqi.models.metrics import Estimate, estimate_all, pr_auc
from mqi.models.split import Fold, Repeat

INNER_FOLDS = 5


@dataclass(frozen=True)
class Evaluation:
    """Results for the parts that were scored, which may not be all of them."""

    scored: np.ndarray
    scores: np.ndarray
    decisions: np.ndarray
    fold_pr_auc: np.ndarray
    metrics: dict[str, Estimate]


def evaluate(
    model: BaseEstimator,
    X: np.ndarray,
    failed: np.ndarray,
    repeats: list[Repeat],
    *,
    seed: int,
    resamples: int = 1000,
    n_jobs: int = 1,
) -> Evaluation:
    """Score every test part with a model that never saw it."""
    folds = [(r, fold) for r, repeat in enumerate(repeats) for fold in repeat]
    results = Parallel(n_jobs=n_jobs)(
        delayed(_fit_fold)(model, X, failed, fold, seed) for _, fold in folds
    )
    scores = np.full((len(repeats), len(failed)), np.nan)
    decisions = np.zeros(scores.shape, dtype=bool)
    for (repeat, (_, test)), (fold_scores, fold_decisions) in zip(folds, results, strict=True):
        if not np.isnan(scores[repeat, test]).all():
            raise ValueError("a part is tested twice in one repeat")
        scores[repeat, test] = fold_scores
        decisions[repeat, test] = fold_decisions

    has_score = ~np.isnan(scores)
    scored = has_score[0]
    if (has_score != scored).any():
        raise ValueError("every repeat must test the same parts")
    scores, decisions = scores[:, scored], decisions[:, scored]
    return Evaluation(
        scored=np.flatnonzero(scored),
        scores=scores,
        decisions=decisions,
        fold_pr_auc=np.array(
            [pr_auc(failed[test], s) for (_, (_, test)), (s, _) in zip(folds, results, strict=True)]
        ),
        metrics=estimate_all(
            failed[scored],
            scores,
            decisions,
            time_blocks(len(failed))[scored],
            resamples=resamples,
            seed=seed,
        ),
    )


def permutation_p(
    model: BaseEstimator,
    X: np.ndarray,
    failed: np.ndarray,
    repeat: Repeat,
    *,
    permutations: int,
    seed: int,
    n_jobs: int = 1,
) -> float:
    """Chance of a PR-AUC this high if the signals only reflected when a part was made.

    The whole pipeline is refitted each time after shuffling which part has which signals,
    among parts from the same period. What the signals reveal about time therefore counts
    as chance, not as skill.

    Results stay with their folds. Shuffling them instead would unbalance the folds, lower
    the scores expected by chance, and make every model look more significant than it is.
    """
    rng = np.random.default_rng(seed)
    periods = time_blocks(len(X))
    orders = [np.arange(len(X)), *(_shuffle_within(periods, rng) for _ in range(permutations))]
    values = Parallel(n_jobs=n_jobs)(
        delayed(_pr_auc_of)(model, X, order, failed, repeat) for order in orders
    )
    actual, chance = values[0], np.array(values[1:])
    return float((1 + (chance >= actual).sum()) / (1 + permutations))


def _shuffle_within(periods: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """A random order of parts in which each stays inside its own period."""
    order = np.arange(len(periods))
    for period in np.unique(periods):
        members = np.flatnonzero(periods == period)
        order[members] = rng.permutation(members)
    return order


def _fit_fold(
    model: BaseEstimator, X: np.ndarray, failed: np.ndarray, fold: Fold, seed: int
) -> tuple[np.ndarray, np.ndarray]:
    train, test = fold
    fitted, threshold = fit_with_threshold(model, X[train], failed[train], seed=seed)
    scores = fitted.predict_proba(X[test])[:, 1]
    return scores, scores >= threshold


def fit_with_threshold(
    model: BaseEstimator, X: np.ndarray, failed: np.ndarray, *, seed: int
) -> tuple[BaseEstimator, float]:
    """Fit a model, and choose its decision threshold from parts held back within X."""
    inner = StratifiedKFold(INNER_FOLDS, shuffle=True, random_state=seed)
    unseen = cross_val_predict(model, X, failed, cv=inner, method="predict_proba")
    return clone(model).fit(X, failed), best_threshold(failed, unseen[:, 1])


def best_threshold(failed: np.ndarray, score: np.ndarray) -> float:
    """Lowest score to flag for the best Matthews correlation. Infinite if nothing helps."""
    order = np.argsort(-score, kind="stable")
    ranked = score[order]
    last_of_tie = np.append(ranked[1:] != ranked[:-1], True)
    tp = np.cumsum(failed[order])[last_of_tie].astype(float)
    flagged = np.flatnonzero(last_of_tie) + 1.0
    n, n_failed = len(failed), failed.sum()
    spread = flagged * (n - flagged) * n_failed * (n - n_failed)
    correlation = np.divide(
        n * tp - flagged * n_failed, np.sqrt(spread), out=np.zeros(len(tp)), where=spread > 0
    )
    best = int(correlation.argmax())
    return float(ranked[last_of_tie][best]) if correlation[best] > 0 else float("inf")


def _pr_auc_of(
    model: BaseEstimator, X: np.ndarray, order: np.ndarray, failed: np.ndarray, repeat: Repeat
) -> float:
    """Score the model after giving each part the signals of the part in the same place of order."""
    scores = np.empty(len(failed))
    for train, test in repeat:
        fitted = clone(model).fit(X[order[train]], failed[train])
        scores[test] = fitted.predict_proba(X[order[test]])[:, 1]
    tested = np.concatenate([test for _, test in repeat])
    return pr_auc(failed[tested], scores[tested])
