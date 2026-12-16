"""Record exactly what produced a result, so that it can be reproduced."""

import hashlib
import json
import platform
import subprocess
from dataclasses import asdict, dataclass
from importlib.metadata import version
from pathlib import Path
from typing import Any, Self

import pandas as pd

from mqi.models.metrics import Estimate

LIBRARIES = ("numpy", "pandas", "scikit-learn", "scipy", "lightgbm")


@dataclass(frozen=True)
class Protocol:
    """Choices that define an evaluation.

    The first three were decided from the data before any model was judged (D-012).
    """

    holdout_share: float = 0.25
    windows: int = 2
    first_train_share: float = 0.4
    folds: int = 5
    repeats: int = 10
    resamples: int = 1000
    permutations: int = 200
    seed: int = 42


@dataclass(frozen=True)
class Manifest:
    model: str
    protocol: Protocol
    data: dict[str, Any]
    environment: dict[str, str]
    stratified: dict[str, Estimate]
    later_production: dict[str, Estimate]
    permutation_p: float
    fold_pr_auc: tuple[float, ...]

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(asdict(self), indent=2) + "\n", encoding="utf-8")

    @classmethod
    def load(cls, path: Path) -> Self:
        content = json.loads(path.read_text(encoding="utf-8"))
        content["protocol"] = Protocol(**content["protocol"])
        for part in ("stratified", "later_production"):
            content[part] = {name: Estimate(**value) for name, value in content[part].items()}
        content["fold_pr_auc"] = tuple(content["fold_pr_auc"])
        return cls(**content)


def describe_data(parts: pd.DataFrame, development: int) -> dict[str, Any]:
    """Identify the table by its contents, not by its file."""
    digest = hashlib.sha256("\n".join(parts.columns).encode())
    digest.update(pd.util.hash_pandas_object(parts, index=False).to_numpy().tobytes())
    return {
        "sha256": digest.hexdigest(),
        "parts": len(parts),
        "development_parts": development,
        "development_failures": int(parts["failed"].iloc[:development].sum()),
    }


def describe_environment() -> dict[str, str]:
    return {
        "commit": _git("rev-parse", "HEAD") or "unknown",
        "uncommitted_changes": "yes" if _git("status", "--porcelain") else "no",
        "python": platform.python_version(),
        "system": platform.system(),
        **{name: version(name) for name in LIBRARIES},
    }


def _git(*arguments: str) -> str:
    try:
        result = subprocess.run(["git", *arguments], capture_output=True, text=True, check=True)
    except OSError, subprocess.CalledProcessError:
        return ""
    return result.stdout.strip()
