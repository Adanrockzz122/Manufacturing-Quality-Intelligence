"""Evaluate the baseline models on the development parts.

Usage:
  uv run python -m mqi.models --holdout-share SHARE --windows N --first-train-share SHARE
  uv run python -m mqi.models --reproduce artifacts/runs/logistic_regression.json

The first form has no default values: all three are recorded decisions.
"""

import argparse
import os
import sys
from pathlib import Path

import pandas as pd

from mqi.config import Settings
from mqi.data.convert import parts_path
from mqi.models.baselines import baselines
from mqi.models.manifest import Manifest, Protocol, describe_data
from mqi.models.train import assess


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.models", description="Evaluate baseline models.")
    parser.add_argument("--holdout-share", type=float)
    parser.add_argument("--windows", type=int)
    parser.add_argument("--first-train-share", type=float)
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
        return _reproduce(Manifest.load(options.reproduce), parts, options.jobs)
    decisions = (options.holdout_share, options.windows, options.first_train_share)
    if None in decisions:
        parser.error("--holdout-share, --windows and --first-train-share are required")
    protocol = Protocol(*decisions, seed=settings.random_seed)
    for name, model in baselines(protocol.seed).items():
        manifest = assess(name, model, parts, protocol, options.jobs)
        manifest.save(settings.artifacts_dir / "runs" / f"{name}.json")
        print(f"\n{name} (permutation p = {manifest.permutation_p:.3f})")
        for metric, value in manifest.stratified.items():
            later = manifest.later_production[metric]
            print(f"  {metric:<15} {value!s:<26} later production {later}")
    return 0


def _reproduce(original: Manifest, parts: pd.DataFrame, jobs: int) -> int:
    development = original.data["development_parts"]
    if describe_data(parts, development) != original.data:
        print("error: the data is not the data used in this manifest", file=sys.stderr)
        return 1
    model = baselines(original.protocol.seed)[original.model]
    again = assess(original.model, model, parts, original.protocol, jobs)
    same = (
        again.stratified == original.stratified
        and again.later_production == original.later_production
        and again.permutation_p == original.permutation_p
    )
    print(f"{original.model}: {'identical results' if same else 'RESULTS DIFFER'}")
    return 0 if same else 1


if __name__ == "__main__":
    sys.exit(main())
