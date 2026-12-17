"""Store fitted models, and refuse to load one that has been altered.

Model files are Python pickles, which can run code when loaded. Only files written here,
whose checksum matches the one recorded beside them, are opened.
"""

import hashlib
import json
from pathlib import Path
from typing import Any

import joblib
from sklearn.base import BaseEstimator


class RegistryError(Exception):
    """The model is missing or not the one that was saved."""


def save_model(model: BaseEstimator, details: dict[str, Any], folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, folder / "model.joblib")
    record = {"sha256": _checksum(folder / "model.joblib"), **details}
    (folder / "record.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")


def load_model(folder: Path) -> tuple[BaseEstimator, dict[str, Any]]:
    try:
        record = json.loads((folder / "record.json").read_text(encoding="utf-8"))
        actual = _checksum(folder / "model.joblib")
    except FileNotFoundError as error:
        raise RegistryError(f"no saved model in {folder}") from error
    if actual != record["sha256"]:
        raise RegistryError(f"{folder / 'model.joblib'} does not match its recorded checksum")
    return joblib.load(folder / "model.joblib"), record


def _checksum(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()
