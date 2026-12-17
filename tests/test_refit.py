import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from mqi.data.columns import SIGNALS
from mqi.data.convert import parts_path, write_table
from mqi.data.synthetic import synthetic_parts
from mqi.models import refit
from mqi.models.evaluate import fit_with_threshold
from mqi.models.registry import load_model


@pytest.fixture
def published(finished_run: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """An empty artifacts folder beside the data and the published record of a finished run."""
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("MQI_DATA_DIR", str(finished_run / "data"))
    monkeypatch.setenv("MQI_ARTIFACTS_DIR", str(tmp_path / "artifacts"))
    monkeypatch.setattr(refit, "PUBLISHED", finished_run / "artifacts" / "runs" / "holdout.json")
    monkeypatch.setattr(
        refit, "ROBUSTNESS", finished_run / "artifacts" / "runs" / "robustness.json"
    )
    return finished_run


def test_refitted_model_is_the_published_one(published: Path, tmp_path: Path) -> None:
    assert refit.main() == 0
    X = pd.read_parquet(parts_path(published / "data"))[SIGNALS].to_numpy()
    original, details = load_model(published / "artifacts" / "models" / "chosen")
    rebuilt, record = load_model(tmp_path / "artifacts" / "models" / "chosen")
    np.testing.assert_array_equal(rebuilt.predict_proba(X), original.predict_proba(X))
    assert record["threshold"] == details["threshold"]
    assert record["data"] == details["data"]


@pytest.mark.usefixtures("published")
def test_refit_cannot_see_the_holdout(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Only development parts reach the fitting step."""
    seen = []

    def spy(model: Any, X: np.ndarray, failed: np.ndarray, *, seed: int) -> Any:
        seen.append(len(X))
        return fit_with_threshold(model, X, failed, seed=seed)

    monkeypatch.setattr(refit, "fit_with_threshold", spy)
    assert refit.main() == 0
    record = json.loads(refit.PUBLISHED.read_text(encoding="utf-8"))
    assert seen == [record["data"]["development_parts"]]
    for name in ("holdout", "candidate_logistic_regression", "robustness"):
        assert (tmp_path / "artifacts" / "runs" / f"{name}.json").exists()


@pytest.mark.usefixtures("published")
def test_other_data_is_refused(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("MQI_DATA_DIR", str(tmp_path / "other"))
    write_table(synthetic_parts(400, seed=9), parts_path(tmp_path / "other"))
    assert refit.main() == 1
    assert "not the data" in capsys.readouterr().err
