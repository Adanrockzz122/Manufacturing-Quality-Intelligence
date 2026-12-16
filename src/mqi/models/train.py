"""Evaluate models on the development parts and write a manifest for each."""

import pandas as pd
from sklearn.base import BaseEstimator

from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.models.evaluate import evaluate, permutation_p
from mqi.models.manifest import Manifest, Protocol, describe_data, describe_environment
from mqi.models.split import expanding_windows, holdout_start, repeated_stratified


def assess(
    name: str, model: BaseEstimator, parts: pd.DataFrame, protocol: Protocol, n_jobs: int = 1
) -> Manifest:
    """Judge one model without touching the holdout.

    Only signals are passed on, so a model cannot see the part number or the time.
    """
    development = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    X = parts[SIGNALS].to_numpy()[:development]
    failed = parts[FAILED].to_numpy()[:development]
    shuffled = repeated_stratified(failed, protocol.folds, protocol.repeats, protocol.seed)
    forward = expanding_windows(failed, protocol.windows, protocol.first_train_share)
    options = {"seed": protocol.seed, "resamples": protocol.resamples, "n_jobs": n_jobs}
    return Manifest(
        model=name,
        protocol=protocol,
        data=describe_data(parts, development),
        environment=describe_environment(),
        stratified=evaluate(model, X, failed, shuffled, **options).metrics,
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
    )
