"""Checks made before the database is touched, so they need no database."""

import json
import shutil
from pathlib import Path

import pytest

from mqi.config import Settings
from mqi.data.convert import parts_path, write_table
from mqi.data.synthetic import synthetic_parts
from mqi.db.engine import database_url
from mqi.db.load import LoadError, development_results, read_inputs


@pytest.fixture
def settings(finished_run: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    """A copy of the finished run that a test may damage."""
    monkeypatch.chdir(tmp_path)
    shutil.copytree(finished_run, tmp_path / "run")
    return Settings(
        data_dir=tmp_path / "run" / "data", artifacts_dir=tmp_path / "run" / "artifacts"
    )


def test_complete_run_is_accepted(settings: Settings) -> None:
    inputs = read_inputs(settings)
    assert len(inputs.parts) == 400
    assert inputs.model["chosen"] == "logistic_regression"


def test_missing_files_are_named(settings: Settings) -> None:
    (settings.artifacts_dir / "analytics" / "shifts.parquet").unlink()
    with pytest.raises(LoadError, match="shifts"):
        read_inputs(settings)
    (settings.artifacts_dir / "scores" / "scores.parquet").unlink()
    with pytest.raises(LoadError, match=r"scores\.parquet"):
        read_inputs(settings)


def test_files_from_different_data_are_refused(settings: Settings) -> None:
    write_table(synthetic_parts(400, seed=9), parts_path(settings.data_dir))
    with pytest.raises(LoadError, match="different data"):
        read_inputs(settings)


def test_one_stale_file_is_named(settings: Settings) -> None:
    path = settings.artifacts_dir / "runs" / "holdout.json"
    content = json.loads(path.read_text(encoding="utf-8"))
    content["data"]["sha256"] = "0" * 64
    path.write_text(json.dumps(content), encoding="utf-8")
    with pytest.raises(LoadError, match="the holdout file"):
        read_inputs(settings)


def test_missing_password_is_explained(settings: Settings) -> None:
    unset = settings.model_copy(update={"db_password": None})
    with pytest.raises(RuntimeError, match="make_env"):
        database_url(unset)


def test_password_is_not_shown_when_settings_are_printed() -> None:
    settings = Settings(db_password="hunter2hunter2")  # type: ignore[arg-type]
    assert "hunter2" not in repr(settings)
    assert "hunter2" not in str(database_url(settings))


def test_development_results_describe_the_model_that_was_scored(tmp_path: Path) -> None:
    """Calibration changes the ranking, so the plain model's results must not stand in."""
    data = {"sha256": "a"}
    plain = {"data": data, "stratified": 1, "later_production": 2, "permutation_p": 0.3}
    final = {"data": data, "model": "x", "stratified": 10, "later_production": 20}
    (tmp_path / "candidate_x.json").write_text(json.dumps(plain), encoding="utf-8")
    uncalibrated = development_results(tmp_path, {"chosen": "x", "calibrated": False})
    assert uncalibrated["stratified"] == 1

    (tmp_path / "calibration.json").write_text(json.dumps(final), encoding="utf-8")
    chosen = {"chosen": "x", "calibrated": True}
    used = development_results(tmp_path, chosen)
    assert (used["stratified"], used["later_production"], used["permutation_p"]) == (10, 20, 0.3)

    (tmp_path / "calibration.json").write_text(json.dumps(final | {"model": "y"}), encoding="utf-8")
    with pytest.raises(LoadError, match="another model"):
        development_results(tmp_path, chosen)
