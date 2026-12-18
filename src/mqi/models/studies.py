"""Two studies added after version 1.0.0. Neither changes the model or its published results.

Usage:
  uv run python -m mqi.models.studies uncertainty   How sure is each risk score?
  uv run python -m mqi.models.studies adaptation    Would refitting have coped better?

Both fit models on development parts only. The uncertainty study scores the holdout parts, as
the published model did, but never reads their results. The plans are in docs/ANALYTICS.md and
were committed before either was first run.
"""

import argparse
import itertools
import json
import os
import sys
from typing import Any

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from sklearn.base import BaseEstimator, clone
from sklearn.pipeline import Pipeline

from mqi.config import Settings
from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path
from mqi.data.periods import time_blocks
from mqi.features.steps import STANDARD
from mqi.models.candidates import calibrated, candidates, lightgbm
from mqi.models.manifest import Protocol, describe_data, describe_environment
from mqi.models.metrics import Estimate, recall_at, roc_auc_within
from mqi.models.split import holdout_start

REFITS = 40
BLOCKS = 4
RECENT = 470
RESAMPLES = 1000


def refit_once(
    model: BaseEstimator, X: np.ndarray, failed: np.ndarray, holdout: np.ndarray, seed: int
) -> np.ndarray:
    """Fit on development parts drawn again with replacement, and score the holdout parts."""
    rng = np.random.default_rng(seed)
    while True:
        chosen = rng.integers(0, len(X), len(X))
        if 5 <= failed[chosen].sum() < len(chosen) - 5:
            break
    fitted = clone(model).fit(X[chosen], failed[chosen])
    scores: np.ndarray = fitted.predict_proba(holdout)[:, 1]
    return scores


def uncertainty(parts: pd.DataFrame, protocol: Protocol, jobs: int) -> dict[str, Any]:
    """Where each holdout part would rank if the published model had been fitted again on
    development parts drawn with replacement."""
    end = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    X, failed = parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()
    model = calibrated(candidates(protocol.seed)["lightgbm"], protocol.seed)
    scores = np.array(
        Parallel(n_jobs=jobs)(
            delayed(refit_once)(model, X[:end], failed[:end], X[end:], protocol.seed + k)
            for k in range(REFITS)
        )
    )
    ranks = (-scores).argsort(axis=1).argsort(axis=1) + 1
    numbers = parts["part_id"].to_numpy()[end:]
    return {
        "refits": REFITS,
        "parts": [
            {
                "part": int(number),
                "rank_low": int(np.quantile(ranks[:, i], 0.05)),
                "rank_middle": int(np.median(ranks[:, i])),
                "rank_high": int(np.quantile(ranks[:, i], 0.95)),
                "risk_low": float(np.quantile(scores[:, i], 0.05)),
                "risk_high": float(np.quantile(scores[:, i], 0.95)),
            }
            for i, number in enumerate(numbers)
        ],
    }


def plain_lightgbm(seed: int) -> Pipeline:
    """The chosen kind of model with its usual settings, so that only the training data differs."""
    return Pipeline([*STANDARD.steps(), ("model", lightgbm(seed))])


def adaptation(parts: pd.DataFrame, protocol: Protocol, jobs: int) -> dict[str, Any]:
    """Four ways to keep a model up to date, judged forward on development parts only."""
    end = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    X, failed = parts[SIGNALS].to_numpy()[:end], parts[FAILED].to_numpy()[:end]
    start = round(protocol.first_train_share * end)
    edges = np.linspace(start, end, BLOCKS + 1).round().astype(int)

    def training(policy: str, left: int) -> np.ndarray:
        """The parts a policy has learned from when the block starting at `left` begins."""
        first = {"never": 0, "every block": 0, "recent only": max(0, left - RECENT)}[policy]
        return np.arange(first, start if policy == "never" else left)

    policies = ("never", "every block", "recent only")

    def run(name: str) -> np.ndarray:
        scores = np.empty(end - start)
        for left, right in itertools.pairwise(edges):
            train = training(name, int(left))
            fitted = plain_lightgbm(protocol.seed).fit(X[train], failed[train])
            scores[left - start : right - start] = fitted.predict_proba(X[left:right])[:, 1]
        return scores

    found = dict(
        zip(policies, Parallel(n_jobs=jobs)(delayed(run)(n) for n in policies), strict=True)
    )
    tested = failed[start:]
    periods = time_blocks(end - start, BLOCKS)
    rng = np.random.default_rng(protocol.seed)
    draws = [rng.integers(0, len(tested), len(tested)) for _ in range(RESAMPLES)]
    usable = [d for d in draws if 0 < tested[d].sum() < len(d)]

    def measure(scores: np.ndarray) -> dict[str, float]:
        return {
            "auc": roc_auc_within(tested, scores, periods),
            "found": recall_at(0.2)(tested, scores),
        }

    def estimate(values: list[float], point: float) -> dict[str, float]:
        low, high = np.quantile(values, [0.025, 0.975])
        return vars(Estimate(point, float(low), float(high)))

    rows = []
    for name, scores in found.items():
        point = measure(scores)
        resampled = [measure_at(scores, tested, periods, d) for d in usable]
        difference = [
            a["auc"] - b["auc"]
            for a, b in zip(
                resampled, [measure_at(found["never"], tested, periods, d) for d in usable],
                strict=True,
            )
        ]  # fmt: skip
        rows.append(
            {
                "policy": name,
                "auc": estimate([r["auc"] for r in resampled], point["auc"]),
                "found": estimate([r["found"] for r in resampled], point["found"]),
                "against_never": estimate(
                    difference, point["auc"] - measure(found["never"])["auc"]
                ),
            }
        )
    return {
        "blocks": BLOCKS,
        "parts": int(end - start),
        "failures": int(tested.sum()),
        "recent": RECENT,
        "policies": rows,
    }


def measure_at(
    scores: np.ndarray, failed: np.ndarray, periods: np.ndarray, chosen: np.ndarray
) -> dict[str, float]:
    return {
        "auc": roc_auc_within(failed[chosen], scores[chosen], periods[chosen]),
        "found": recall_at(0.2)(failed[chosen], scores[chosen]),
    }


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.models.studies")
    parser.add_argument("study", choices=["uncertainty", "adaptation"])
    parser.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 1) // 2))
    options = parser.parse_args(arguments)
    settings = Settings()
    parts = pd.read_parquet(parts_path(settings.data_dir))
    protocol = Protocol(seed=settings.random_seed)
    study = uncertainty if options.study == "uncertainty" else adaptation
    record = {
        "data": describe_data(parts, holdout_start(parts[TESTED_AT], protocol.holdout_share)),
        "environment": describe_environment(),
        **study(parts, protocol, options.jobs),
    }
    path = settings.artifacts_dir / "runs" / f"{options.study}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(record, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
