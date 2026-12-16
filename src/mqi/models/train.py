"""Evaluate models on the development parts and write a manifest for each."""

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator

from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.models.baselines import TIME_ONLY
from mqi.models.evaluate import evaluate, permutation_p
from mqi.models.manifest import Manifest, Protocol, describe_data, describe_environment
from mqi.models.metrics import Estimate, compare_folds
from mqi.models.split import expanding_windows, holdout_start, repeated_stratified


def inputs_for(name: str, parts: pd.DataFrame) -> np.ndarray:
    """What a model may see: the signals, or for the time-only baseline the time alone."""
    columns = parts[SIGNALS]
    if name == TIME_ONLY:
        columns = (parts[[TESTED_AT]] - parts[TESTED_AT].iloc[0]) / pd.Timedelta(days=1)
    values: np.ndarray = columns.to_numpy(dtype=float)
    return values


def assess(
    name: str, model: BaseEstimator, parts: pd.DataFrame, protocol: Protocol, n_jobs: int = 1
) -> Manifest:
    """Judge one model without touching the holdout."""
    development = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    X = inputs_for(name, parts)[:development]
    failed = parts[FAILED].to_numpy()[:development]
    shuffled = repeated_stratified(failed, protocol.folds, protocol.repeats, protocol.seed)
    forward = expanding_windows(failed, protocol.windows, protocol.first_train_share)
    options = {"seed": protocol.seed, "resamples": protocol.resamples, "n_jobs": n_jobs}
    stratified = evaluate(model, X, failed, shuffled, **options)
    return Manifest(
        model=name,
        protocol=protocol,
        data=describe_data(parts, development),
        environment=describe_environment(),
        stratified=stratified.metrics,
        later_production=evaluate(model, X, failed, forward, **options).metrics,
        permutation_p=permutation_p(
            model,
            X,
            failed,
            shuffled[0],
            permutations=protocol.permutations,
            seed=protocol.seed,
            n_jobs=n_jobs,
        ),
        fold_pr_auc=tuple(stratified.fold_pr_auc.tolist()),
    )


def advantage(model: Manifest, over: Manifest) -> Estimate:
    """How much higher the model's PR-AUC is, on the same folds, with a 95% interval."""
    if model.protocol != over.protocol or model.data != over.data:
        raise ValueError("models can be compared only on the same data and protocol")
    return compare_folds(
        np.array(model.fold_pr_auc),
        np.array(over.fold_pr_auc),
        test_to_train=1 / (model.protocol.folds - 1),
    )
