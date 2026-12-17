"""Evaluate the baseline models on the development parts, or check a stored result.

Usage:
  uv run python -m mqi.models
  uv run python -m mqi.models --reproduce docs/results/selection/candidate_lightgbm.json

Reproducing never touches the holdout.
"""

import argparse
import os
import sys
from pathlib import Path

import pandas as pd
from sklearn.base import BaseEstimator

from mqi.config import Settings
from mqi.data.convert import parts_path
from mqi.models.baselines import TIME_ONLY, baselines
from mqi.models.candidates import candidates
from mqi.models.manifest import Manifest, Protocol, describe_data
from mqi.models.train import advantage, assess


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.models", description="Evaluate baseline models.")
    parser.add_argument("--reproduce", type=Path, help="rerun the model in this manifest")
    # Using every logical core was measured to be slower than using half of them.
    half = max(1, (os.cpu_count() or 1) // 2)
    parser.add_argument("--jobs", type=int, default=half, help="parallel jobs, default %(default)s")
    options = parser.parse_args(arguments)

    settings = Settings()
    path = parts_path(settings.data_dir)
    if not path.exists():
        print(f"error: {path} not found. Build it with: python -m mqi.data", file=sys.stderr)
        return 1
    parts = pd.read_parquet(path)

    if options.reproduce:
        original = Manifest.load(options.reproduce)
        # Candidates share names with baselines but are prepared differently.
        candidate = options.reproduce.name.startswith("candidate_")
        models = (candidates if candidate else baselines)(original.protocol.seed)
        return _reproduce(original, models[original.model], parts, options.jobs)
    protocol = Protocol(seed=settings.random_seed)
    manifests: dict[str, Manifest] = {}
    for name, model in baselines(protocol.seed).items():
        manifest = assess(name, model, parts, protocol, options.jobs)
        manifest.save(settings.artifacts_dir / "runs" / f"{name}.json")
        manifests[name] = manifest
        _show(manifest, manifests.get(TIME_ONLY))
    return 0


def _show(manifest: Manifest, time_only: Manifest | None) -> None:
    print(f"\n{manifest.model} (permutation p = {manifest.permutation_p:.3f})")
    for metric, value in manifest.stratified.items():
        print(f"  {metric:<23} {value!s:<26} later production {manifest.later_production[metric]}")
    if time_only and manifest.model != TIME_ONLY:
        print(f"  PR-AUC above time alone {advantage(manifest, over=time_only)}", flush=True)


def _reproduce(original: Manifest, model: BaseEstimator, parts: pd.DataFrame, jobs: int) -> int:
    development = original.data["development_parts"]
    if describe_data(parts, development) != original.data:
        print("error: the data is not the data used in this manifest", file=sys.stderr)
        return 1
    again = assess(original.model, model, parts, original.protocol, jobs)
    same = (
        again.stratified == original.stratified
        and again.later_production == original.later_production
        and again.permutation_p == original.permutation_p
        and again.fold_pr_auc == original.fold_pr_auc
    )
    print(f"{original.model}: {'identical results' if same else 'RESULTS DIFFER'}")
    return 0 if same else 1


if __name__ == "__main__":
    sys.exit(main())
