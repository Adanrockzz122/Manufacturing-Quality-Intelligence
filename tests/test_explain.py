import json
from dataclasses import asdict
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
import shap
from sklearn.base import clone
from sklearn.dummy import DummyClassifier
from sklearn.pipeline import Pipeline

from mqi.data import synthetic
from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path, write_table
from mqi.data.synthetic import synthetic_parts
from mqi.explain import __main__ as command
from mqi.explain.contributions import explain, stability
from mqi.explain.scoring import score_parts
from mqi.models.candidates import calibrated, candidates
from mqi.models.manifest import Protocol, describe_data
from mqi.models.registry import save_model
from mqi.models.split import holdout_start, repeated_stratified


@pytest.fixture(scope="module")
def arrays() -> tuple[np.ndarray, np.ndarray]:
    parts = synthetic_parts(400, seed=2)
    return parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()


@pytest.mark.parametrize(
    ("name", "scale"),
    [
        ("logistic_regression", "log-odds"),
        ("random_forest", "probability"),
        ("lightgbm", "log-odds"),
    ],
)
def test_contributions_add_up_to_the_model_output(
    arrays: tuple[np.ndarray, np.ndarray], name: str, scale: str
) -> None:
    X, failed = arrays
    model = candidates(0)[name].fit(X[:300], failed[:300])
    result = explain(model, X[:300], X[300:])
    score = model.predict_proba(X[300:])[:, 1]
    expected = score if scale == "probability" else np.log(score / (1 - score))
    total = result.contributions.sum(axis=1) + result.base_value
    np.testing.assert_allclose(total, expected, atol=1e-5)
    assert result.scale == scale
    assert result.importance.index[0] == synthetic.PREDICTIVE
    again = explain(model, X[:300], X[300:])
    pd.testing.assert_frame_equal(result.contributions, again.contributions)


def test_lightgbm_values_match_the_shap_library(arrays: tuple[np.ndarray, np.ndarray]) -> None:
    X, failed = arrays
    model = candidates(0)["lightgbm"].fit(X[:300], failed[:300])
    preparation, booster = model.best_estimator_[:-1], model.best_estimator_[-1].booster_
    reference = shap.TreeExplainer(booster)(preparation.transform(X[300:]))
    ours = explain(model, X[:300], X[300:])
    np.testing.assert_allclose(ours.contributions.to_numpy(), reference.values, atol=1e-9)
    assert ours.base_value == pytest.approx(np.ravel(reference.base_values)[0])


def test_planted_signal_is_stable_and_noise_is_not(
    arrays: tuple[np.ndarray, np.ndarray],
) -> None:
    X, failed = arrays
    folds = repeated_stratified(failed, 5, 1, 0)[0]
    table = stability(candidates(0)["random_forest"], X, failed, folds)
    assert table.index[0] == synthetic.PREDICTIVE
    assert table["folds_in_top"].iloc[0] == 5
    assert table["folds_in_top"].iloc[10] < 5


def test_unknown_model_is_refused(arrays: tuple[np.ndarray, np.ndarray]) -> None:
    X, failed = arrays
    model = Pipeline([*candidates(0)["random_forest"].steps[:-1], ("model", DummyClassifier())])
    with pytest.raises(TypeError, match="DummyClassifier"):
        explain(model.fit(X, failed), X, X)


def test_calibrated_model_is_explained_before_calibration(
    arrays: tuple[np.ndarray, np.ndarray],
) -> None:
    X, failed = arrays
    model = calibrated(candidates(0)["logistic_regression"], 0).fit(X[:300], failed[:300])
    result = explain(model, X[:300], X[300:])
    members = [m.estimator.decision_function(X[300:]) for m in model.calibrated_classifiers_]
    total = result.contributions.sum(axis=1) + result.base_value
    np.testing.assert_allclose(total, np.mean(members, axis=0), atol=1e-6)


PROTOCOL = Protocol(folds=3, repeats=1, resamples=10, permutations=1, seed=0)


def test_every_later_part_is_scored_once_by_an_earlier_model() -> None:
    parts = synthetic_parts(400, seed=2)
    end = holdout_start(parts[TESTED_AT], PROTOCOL.holdout_share)
    model = candidates(0)["logistic_regression"]
    chosen = clone(model).fit(parts[SIGNALS].to_numpy()[:end], parts[FAILED].to_numpy()[:end])
    result = score_parts(parts, PROTOCOL, model, chosen)
    scores = result.scores
    assert scores["part_id"].tolist() == list(range(round(end * 0.4) + 1, 401))
    assert scores["scored_by"].unique().tolist() == ["window_1", "window_2", "holdout"]
    assert scores["risk"].between(0, 1).all()
    np.testing.assert_allclose(scores["risk"], 1 / (1 + np.exp(-scores["raw_score"])), atol=1e-6)
    for _, group in scores.groupby("scored_by"):
        assert sorted(group["risk_rank"]) == list(range(1, len(group) + 1))
        assert group.sort_values("risk_rank")["risk"].is_monotonic_decreasing

    reasons = result.contributions
    assert len(reasons) == 10 * len(scores)
    first = reasons[reasons["part_id"] == 400]["contribution"].abs()
    assert first.is_monotonic_decreasing

    later = parts.copy()
    later.loc[end:, FAILED] = ~later.loc[end:, FAILED]
    again = score_parts(later, PROTOCOL, model, chosen)
    pd.testing.assert_frame_equal(again.scores, scores)


def test_command_needs_the_model_and_its_own_data(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    parts = synthetic_parts(400, seed=2)
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("MQI_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("MQI_ARTIFACTS_DIR", str(tmp_path / "artifacts"))
    write_table(parts, parts_path(tmp_path / "data"))
    assert command.main() == 1
    assert "no saved model" in capsys.readouterr().err

    end = holdout_start(parts[TESTED_AT], PROTOCOL.holdout_share)
    X, failed = parts[SIGNALS].to_numpy()[:end], parts[FAILED].to_numpy()[:end]
    details = {
        "chosen": "logistic_regression",
        "calibrated": False,
        "protocol": asdict(PROTOCOL),
        "data": describe_data(parts, end),
    }
    model = candidates(0)["logistic_regression"].fit(X, failed)
    save_model(model, details, tmp_path / "artifacts" / "models" / "chosen")
    assert command.main() == 0
    summary = json.loads(
        (tmp_path / "artifacts" / "runs" / "explanations.json").read_text(encoding="utf-8")
    )
    assert summary["signals"][0]["signal"] == synthetic.PREDICTIVE
    assert summary["signals"][0]["folds_in_top_10"] == summary["folds"] == 6
    assert (tmp_path / "artifacts" / "scores" / "contributions.parquet").exists()

    write_table(synthetic_parts(400, seed=3), parts_path(tmp_path / "data"))
    assert command.main() == 1
    assert "different data" in capsys.readouterr().err
