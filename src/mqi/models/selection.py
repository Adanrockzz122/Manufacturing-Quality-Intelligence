"""Choose a model by the rule in docs/TESTING.md, then score the holdout once.

Usage, in this order:
  uv run python -m mqi.models.selection imbalance
  uv run python -m mqi.models.selection candidates
  uv run python -m mqi.models.selection calibration --model NAME
  uv run python -m mqi.models.selection holdout --model NAME [--calibrated]
"""

import argparse
import json
import os
import sys
from dataclasses import asdict
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.base import BaseEstimator

from mqi.config import Settings
from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path
from mqi.data.periods import time_blocks
from mqi.models.baselines import TIME_ONLY, baselines
from mqi.models.candidates import BY_SIMPLICITY, calibrated, candidates, imbalance_options
from mqi.models.evaluate import evaluate, fit_with_threshold
from mqi.models.manifest import Manifest, Protocol, describe_data, describe_environment
from mqi.models.metrics import Estimate, compare_folds, estimate_all
from mqi.models.registry import save_model
from mqi.models.split import expanding_windows, holdout_start, repeated_stratified
from mqi.models.train import advantage, assess, inputs_for

MAX_P = 0.01
MAX_CALIBRATION_LOSS = 0.01
BUDGET = "recall_at_20%"


def unmet_criteria(model: Manifest, time_only: Manifest) -> list[str]:
    """Which go or no-go criteria the model misses. They were fixed in docs/TESTING.md."""
    failure_rate = model.data["development_failures"] / model.data["development_parts"]
    later = model.later_production["roc_auc_within_periods"].value
    checks = {
        "PR-AUC above the failure rate": model.stratified["pr_auc"].low > failure_rate,
        "shuffle test": model.permutation_p < MAX_P,
        "finds more than random inspection": model.stratified[BUDGET].low > 0.2,
        "later production points the same way": later > 0.5,
        "better than time alone": advantage(model, over=time_only).low > 0,
    }
    return [name for name, met in checks.items() if not met]


def choose(manifests: dict[str, Manifest], time_only: Manifest) -> str | None:
    """The simplest acceptable model within one standard error of the best acceptable one.

    A model more complex than logistic regression must also clearly beat it.
    """
    simplest = BY_SIMPLICITY[0]
    acceptable = [
        name
        for name in BY_SIMPLICITY
        if not unmet_criteria(manifests[name], time_only)
        and (name == simplest or advantage(manifests[name], over=manifests[simplest]).low > 0)
    ]
    if not acceptable:
        return None
    best = max(acceptable, key=lambda n: manifests[n].stratified["pr_auc"].value)
    for name in acceptable:
        shortfall = advantage(manifests[best], over=manifests[name])
        if name == best or shortfall.value <= _standard_error(shortfall, manifests[name]):
            return name
    raise AssertionError("the best model is always within range of itself")


def _standard_error(difference: Estimate, manifest: Manifest) -> float:
    half = (difference.high - difference.low) / 2
    return float(half / stats.t.ppf(0.975, len(manifest.fold_pr_auc) - 1))


def compare_imbalance(parts: pd.DataFrame, protocol: Protocol, n_jobs: int) -> dict[str, Any]:
    X, failed, _ = _development(parts, protocol)
    splits = repeated_stratified(failed, protocol.folds, protocol.repeats, protocol.seed)
    results: dict[str, Any] = {}
    for name, options in imbalance_options(protocol.seed).items():
        folds: dict[str, np.ndarray] = {}
        results[name] = {}
        for option, model in options.items():
            outcome = evaluate(
                model,
                X,
                failed,
                splits,
                seed=protocol.seed,
                resamples=protocol.resamples,
                n_jobs=n_jobs,
            )
            folds[option] = outcome.fold_pr_auc
            change = compare_folds(folds[option], folds["none"], 1 / (protocol.folds - 1))
            results[name][option] = {
                "pr_auc_change": asdict(change),
                **{metric: asdict(value) for metric, value in outcome.metrics.items()},
            }
            print(
                f"{name:<15}{option:<15}PR-AUC {outcome.metrics['pr_auc']}  change {change}  "
                f"Brier {outcome.metrics['brier'].value:.4f}",
                flush=True,
            )
    return results


def compare_calibration(
    model: BaseEstimator, plain: Manifest, parts: pd.DataFrame, protocol: Protocol, n_jobs: int
) -> dict[str, Any]:
    """Judge the calibrated model on the folds already used for the plain one.

    The shuffle test is not repeated, because the rule for calibration does not use it. Its
    result therefore describes the plain model. Each sigmoid keeps the order of scores, but
    calibration also averages five fitted models, so the ranking of parts does change.
    """
    X, failed, _ = _development(parts, protocol)
    shuffled = repeated_stratified(failed, protocol.folds, protocol.repeats, protocol.seed)
    forward = expanding_windows(failed, protocol.windows, protocol.first_train_share)
    options = {"seed": protocol.seed, "resamples": protocol.resamples, "n_jobs": n_jobs}
    wrapped = calibrated(model, protocol.seed)
    outcome = evaluate(wrapped, X, failed, shuffled, **options)
    later = evaluate(wrapped, X, failed, forward, **options)
    change = compare_folds(
        outcome.fold_pr_auc, np.array(plain.fold_pr_auc), 1 / (protocol.folds - 1)
    )
    use = (
        outcome.metrics["brier"].value <= plain.stratified["brier"].value
        and change.value >= -MAX_CALIBRATION_LOSS
    )
    return {
        "use_calibration": bool(use),
        "pr_auc_change": asdict(change),
        "stratified": {name: asdict(value) for name, value in outcome.metrics.items()},
        "later_production": {name: asdict(value) for name, value in later.metrics.items()},
        "mean_predicted_risk": float(outcome.scores.mean()),
        "mean_predicted_risk_later": float(later.scores.mean()),
        "actual_failure_rate": float(failed.mean()),
        "actual_failure_rate_later": float(failed[later.scored].mean()),
    }


def score_holdout(
    name: str, model: BaseEstimator, parts: pd.DataFrame, protocol: Protocol
) -> tuple[dict[str, Any], BaseEstimator, float]:
    """Fit on every development part and score the parts set aside at the start."""
    start = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    X, failed = inputs_for(name, parts), parts[FAILED].to_numpy()
    fitted, threshold = fit_with_threshold(model, X[:start], failed[:start], seed=protocol.seed)
    scores = fitted.predict_proba(X[start:])[:, 1]
    metrics = estimate_all(
        failed[start:],
        scores[None],
        (scores >= threshold)[None],
        # Periods of about the same length as those used in development.
        time_blocks(len(parts) - start, 3),
        resamples=protocol.resamples,
        seed=protocol.seed,
    )
    summary = {metric: asdict(value) for metric, value in metrics.items()}
    return summary | {"mean_predicted_risk": float(scores.mean())}, fitted, threshold


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.models.selection")
    parser.add_argument("stage", choices=["imbalance", "candidates", "calibration", "holdout"])
    parser.add_argument("--model", choices=BY_SIMPLICITY)
    parser.add_argument("--calibrated", action="store_true")
    parser.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 1) // 2))
    options = parser.parse_args(arguments)
    if options.stage in ("calibration", "holdout") and not options.model:
        parser.error("--model is required for this stage")

    settings = Settings()
    parts = pd.read_parquet(parts_path(settings.data_dir))
    protocol = Protocol(seed=settings.random_seed)
    runs = settings.artifacts_dir / "runs"
    runs.mkdir(parents=True, exist_ok=True)

    if options.stage == "imbalance":
        _write(
            runs / "imbalance.json",
            _record(parts, protocol, results=compare_imbalance(parts, protocol, options.jobs)),
        )
        return 0
    if options.stage == "candidates":
        return _run_candidates(parts, protocol, runs, options.jobs)
    model = candidates(protocol.seed)[options.model]
    if options.stage == "calibration":
        plain = Manifest.load(runs / f"candidate_{options.model}.json")
        results = compare_calibration(model, plain, parts, protocol, options.jobs)
        _write(runs / "calibration.json", _record(parts, protocol, model=options.model, **results))
        print(json.dumps(results, indent=2))
        return 0
    return _run_holdout(parts, protocol, settings, options.model, model, options.calibrated)


def _run_candidates(parts: pd.DataFrame, protocol: Protocol, runs: Path, jobs: int) -> int:
    time_only = assess(TIME_ONLY, baselines(protocol.seed)[TIME_ONLY], parts, protocol, jobs)
    manifests = {}
    for name, model in candidates(protocol.seed).items():
        manifests[name] = assess(name, model, parts, protocol, jobs)
        manifests[name].save(runs / f"candidate_{name}.json")
        missed = unmet_criteria(manifests[name], time_only)
        print(f"\n{name}: p = {manifests[name].permutation_p:.3f}, misses {missed or 'nothing'}")
        print(f"  above time alone: {advantage(manifests[name], over=time_only)}")
        for metric, value in manifests[name].stratified.items():
            later = manifests[name].later_production[metric]
            print(f"  {metric:<23} {value!s:<26} later production {later}", flush=True)
    print(f"\nchosen by the rule: {choose(manifests, time_only)}")
    return 0


def _run_holdout(
    parts: pd.DataFrame,
    protocol: Protocol,
    settings: Settings,
    name: str,
    model: BaseEstimator,
    use_calibration: bool,
) -> int:
    path = settings.artifacts_dir / "runs" / "holdout.json"
    published = Path("docs/results/selection/holdout.json")
    if path.exists() or published.exists():
        print(
            "error: the holdout has already been scored. It is used once. See docs/MODEL_CARD.md",
            file=sys.stderr,
        )
        return 1
    chosen = calibrated(model, protocol.seed) if use_calibration else model
    results = {}
    for baseline, estimator in baselines(protocol.seed).items():
        results[f"baseline_{baseline}"], _, _ = score_holdout(baseline, estimator, parts, protocol)
    results["chosen"], fitted, threshold = score_holdout(name, chosen, parts, protocol)
    record = _record(parts, protocol, chosen=name, calibrated=use_calibration, results=results)
    _write(path, record)
    details = {k: v for k, v in record.items() if k != "results"}
    details |= {"threshold": threshold, "inputs": SIGNALS}
    save_model(fitted, details, settings.artifacts_dir / "models" / "chosen")
    for label, metrics in results.items():
        print(f"\n{label}")
        for metric, value in metrics.items():
            print(f"  {metric:<23} {Estimate(**value) if isinstance(value, dict) else value}")
    return 0


def _development(parts: pd.DataFrame, protocol: Protocol) -> tuple[np.ndarray, np.ndarray, int]:
    end = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    return parts[SIGNALS].to_numpy()[:end], parts[FAILED].to_numpy()[:end], end


def _record(parts: pd.DataFrame, protocol: Protocol, **content: Any) -> dict[str, Any]:
    end = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    return {
        "protocol": asdict(protocol),
        "data": describe_data(parts, end),
        "environment": describe_environment(),
        **content,
    }


def _write(path: Path, content: dict[str, Any]) -> None:
    path.write_text(json.dumps(content, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
