"""Measure what each preprocessing step adds, on the folds used for every other model.

Usage: uv run python -m mqi.models.ablation [--jobs N]
"""

import argparse
import json
import os
from dataclasses import asdict, replace
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from mqi.config import Settings
from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path
from mqi.features.steps import Preparation
from mqi.models.evaluate import evaluate
from mqi.models.manifest import Protocol, describe_data, describe_environment
from mqi.models.metrics import compare_folds
from mqi.models.split import holdout_start, repeated_stratified

# Each change is made alone, to the reference preparation of each model.
CHANGES: dict[str, dict[str, Any]] = {
    "drop_mostly_empty": {"max_missing": 0.5},
    "drop_redundant": {"redundancy": 0.95},
    "keep_40": {"keep": 40},
    "keep_20": {"keep": 20},
    "missing_flags": {"missing_flags": True},
    "by_rank": {"by_rank": True},
}


def references(seed: int) -> dict[str, tuple[Preparation, BaseEstimator]]:
    """Each model with the least preparation it can work with."""
    return {
        "logistic_regression": (
            Preparation(scale=True),
            # All signals are kept here, so stronger shrinkage than the default is needed.
            LogisticRegression(alpha=100, max_iter=5000),
        ),
        "random_forest": (
            Preparation(),
            RandomForestClassifier(n_estimators=100, min_samples_leaf=5, random_state=seed),
        ),
    }


def ablate(parts: pd.DataFrame, protocol: Protocol, n_jobs: int = 1) -> dict[str, Any]:
    """Results for every model and change, with the difference from its reference."""
    development = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    X = parts[SIGNALS].to_numpy()[:development]
    failed = parts[FAILED].to_numpy()[:development]
    splits = repeated_stratified(failed, protocol.folds, protocol.repeats, protocol.seed)
    results: dict[str, Any] = {}
    for name, (preparation, model) in references(protocol.seed).items():
        reference: np.ndarray | None = None
        results[name] = {}
        for change, options in {"reference": {}, **CHANGES}.items():
            prepared = Pipeline([*replace(preparation, **options).steps(), ("model", model)])
            outcome = evaluate(
                prepared,
                X,
                failed,
                splits,
                seed=protocol.seed,
                resamples=protocol.resamples,
                n_jobs=n_jobs,
            )
            if reference is None:
                reference = outcome.fold_pr_auc
            difference = compare_folds(
                outcome.fold_pr_auc, reference, test_to_train=1 / (protocol.folds - 1)
            )
            results[name][change] = {
                "pr_auc": asdict(outcome.metrics["pr_auc"]),
                "roc_auc_within_periods": asdict(outcome.metrics["roc_auc_within_periods"]),
                "pr_auc_change": asdict(difference),
            }
            print(f"{name:<20} {change:<18} {outcome.metrics['pr_auc']}  change {difference}")
    return {
        "protocol": asdict(protocol),
        "data": describe_data(parts, development),
        "environment": describe_environment(),
        "results": results,
    }


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.models.ablation")
    parser.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 1) // 2))
    options = parser.parse_args(arguments)
    settings = Settings()
    parts = pd.read_parquet(parts_path(settings.data_dir))
    outcome = ablate(parts, Protocol(seed=settings.random_seed), options.jobs)
    path: Path = settings.artifacts_dir / "runs" / "ablation.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(outcome, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
