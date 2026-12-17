"""Work a published result out again and compare it with its record.

Usage: python -m mqi.start.reproduce events|links|time_only|logistic_regression

Ends with 0 if it matches, 1 if it differs and 2 if it could not be done. The last line says so
in words. The holdout is never scored.
"""

import json
import math
import os
import sys
from pathlib import Path
from typing import Any

import pandas as pd

from mqi.analytics.documents import changes_and_families
from mqi.analytics.robustness import Settings as Checks
from mqi.analytics.robustness import links_replicate
from mqi.config import Settings
from mqi.data.convert import parts_path
from mqi.models.baselines import baselines
from mqi.models.manifest import Manifest
from mqi.models.train import assess

PUBLISHED = Path(__file__).resolve().parents[3] / "docs" / "results"
NAMES = ("events", "links", "time_only", "logistic_regression")
# Other processors can differ in the last digits.
TOLERANCE = 1e-9


def same(first: Any, second: Any) -> bool:
    """Equal in shape, and in every number to within TOLERANCE."""
    if isinstance(first, dict) and isinstance(second, dict):
        return first.keys() == second.keys() and all(same(v, second[k]) for k, v in first.items())
    if isinstance(first, list | tuple) and isinstance(second, list | tuple):
        return len(first) == len(second) and all(map(same, first, second, strict=True))
    if isinstance(first, float | int) and isinstance(second, float | int):
        return math.isclose(first, second, rel_tol=TOLERANCE, abs_tol=TOLERANCE)
    return bool(first == second)


def again(name: str, parts: pd.DataFrame, settings: Settings) -> tuple[Any, Any]:
    """The stored result and the new one."""
    if name == "events":
        fresh = json.loads(json.dumps(changes_and_families(parts, settings.random_seed)))
        folder = settings.artifacts_dir / "analytics"
        stored = {k: json.loads((folder / f"{k}.json").read_text(encoding="utf-8")) for k in fresh}
        return stored, fresh
    if name == "links":
        record = json.loads((PUBLISHED / "robustness.json").read_text(encoding="utf-8"))
        return record["links"], links_replicate(parts, Checks(**record["settings"]))
    original = Manifest.load(PUBLISHED / "baselines" / f"{name}.json")
    model = baselines(original.protocol.seed)[name]
    jobs = max(1, (os.cpu_count() or 1) // 2)
    return _results(original), _results(assess(name, model, parts, original.protocol, jobs))


def _results(manifest: Manifest) -> dict[str, Any]:
    def plain(measures: dict[str, Any]) -> dict[str, list[float]]:
        return {name: [v.value, v.low, v.high] for name, v in measures.items()}

    return {
        "stratified": plain(manifest.stratified),
        "later": plain(manifest.later_production),
        "p": manifest.permutation_p,
        "folds": list(manifest.fold_pr_auc),
    }


def main(arguments: list[str] | None = None) -> int:
    given = sys.argv[1:] if arguments is None else arguments
    if len(given) != 1 or given[0] not in NAMES:
        print(f"Name one of these: {', '.join(NAMES)}")
        return 2
    settings = Settings()
    try:
        parts = pd.read_parquet(parts_path(settings.data_dir))
        stored, fresh = again(given[0], parts, settings)
    except (OSError, KeyError, ValueError) as error:
        print(f"It could not be done: {error}")
        return 2
    if same(stored, fresh):
        print("Identical to the stored record, to nine digits.")
        return 0
    print("It differs from the stored record.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
