import json
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from sklearn.pipeline import Pipeline

from mqi.data.columns import FAILED, SIGNALS
from mqi.data.convert import parts_path, write_table
from mqi.data.synthetic import synthetic_parts
from mqi.models import selection
from mqi.models.candidates import calibrated, candidates, forest, imbalance_options
from mqi.models.manifest import Manifest, Protocol
from mqi.models.metrics import Estimate, brier
from mqi.models.registry import RegistryError, load_model, save_model
from mqi.models.selection import choose, score_holdout, unmet_criteria

SMALL = Protocol(folds=3, repeats=1, resamples=20, permutations=3, seed=0)


@pytest.fixture(scope="module")
def parts() -> pd.DataFrame:
    return synthetic_parts(400, seed=2)


def manifest(pr_auc: float, *, spread: float = 0.02, p: float = 0.005) -> Manifest:
    """A result that meets every criterion unless told otherwise."""
    rng = np.random.default_rng(0)
    good = Estimate(0.7, 0.6, 0.8)
    metrics = {
        "pr_auc": Estimate(pr_auc, pr_auc - 0.02, pr_auc + 0.02),
        "recall_at_20%": Estimate(0.5, 0.4, 0.6),
        "roc_auc_within_periods": good,
    }
    return Manifest(
        model="m",
        protocol=SMALL,
        data={"development_parts": 100, "development_failures": 7},
        environment={},
        stratified=metrics,
        later_production=metrics,
        permutation_p=p,
        fold_pr_auc=tuple(pr_auc + rng.normal(scale=spread, size=50)),
    )


TIME = manifest(0.10)


def test_criteria_are_checked_one_by_one() -> None:
    good = manifest(0.20)
    assert unmet_criteria(good, TIME) == []
    assert unmet_criteria(replace(good, permutation_p=0.02), TIME) == ["shuffle test"]
    assert unmet_criteria(manifest(0.08), TIME) == [
        "PR-AUC above the failure rate",
        "better than time alone",
    ]
    weak = good.stratified | {"recall_at_20%": Estimate(0.3, 0.19, 0.4)}
    assert unmet_criteria(replace(good, stratified=weak), TIME) == [
        "finds more than random inspection"
    ]
    worse_later = good.stratified | {"roc_auc_within_periods": Estimate(0.49, 0.4, 0.6)}
    assert unmet_criteria(replace(good, later_production=worse_later), TIME) == [
        "later production points the same way"
    ]


def noisy(pr_auc: float) -> Manifest:
    """Folds vary independently of the other candidates, as they do in practice."""
    folds = np.random.default_rng(int(pr_auc * 1000)).normal(pr_auc, 0.05, 50)
    return replace(manifest(pr_auc), fold_pr_auc=tuple(folds - folds.mean() + pr_auc))


def test_simplest_of_similar_models_is_chosen() -> None:
    models = {
        "logistic_regression": noisy(0.199),
        "random_forest": noisy(0.200),
        "lightgbm": noisy(0.205),
    }
    assert choose(models, TIME) == "logistic_regression"


def test_clearly_better_model_is_chosen() -> None:
    models = {
        "logistic_regression": noisy(0.15),
        "random_forest": noisy(0.40),
        "lightgbm": noisy(0.40),
    }
    assert choose(models, TIME) == "random_forest"


def test_unacceptable_models_are_never_chosen() -> None:
    chance = replace(noisy(0.40), permutation_p=0.5)
    models = {"logistic_regression": noisy(0.05), "random_forest": noisy(0.2), "lightgbm": chance}
    assert choose(models, TIME) == "random_forest"
    assert choose(dict.fromkeys(models, chance), TIME) is None


def test_complex_model_must_clearly_beat_logistic_regression() -> None:
    weak = replace(noisy(0.20), permutation_p=0.5)
    models = dict.fromkeys(("random_forest", "lightgbm"), noisy(0.205))
    assert choose({"logistic_regression": weak, **models}, TIME) is None


@pytest.mark.parametrize("name", ["logistic_regression", "random_forest", "lightgbm"])
def test_candidates_learn_and_repeat_exactly(parts: pd.DataFrame, name: str) -> None:
    X, failed = parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()
    first, second = (
        candidates(0)[name].fit(X[:300], failed[:300]).predict_proba(X[300:])[:, 1]
        for _ in range(2)
    )
    np.testing.assert_array_equal(first, second)
    assert first[failed[300:]].mean() > first[~failed[300:]].mean()


def test_resampling_changes_training_only(parts: pd.DataFrame) -> None:
    X, failed = parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()
    for options in imbalance_options(0).values():
        for name in ("undersampling", "smote"):
            fitted = options[name].fit(X[:300], failed[:300])
            assert len(fitted.predict_proba(X[300:])) == 100
            sampled = Pipeline(fitted.steps[:-2]).transform(X[:300])
            _, labels = fitted.named_steps["resample"].fit_resample(sampled, failed[:300])
            assert labels.mean() == pytest.approx(0.25, abs=0.01)


def test_calibration_repairs_distorted_probabilities(parts: pd.DataFrame) -> None:
    """Class weights inflate every risk. Calibration should bring it back."""
    X, failed = parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()
    model = imbalance_options(0)["lightgbm"]["class_weights"]
    raw = model.fit(X[:300], failed[:300]).predict_proba(X[300:])[:, 1]
    fixed = calibrated(model, 0).fit(X[:300], failed[:300]).predict_proba(X[300:])[:, 1]
    assert brier(failed[300:], fixed) < brier(failed[300:], raw)
    assert fixed.mean() == pytest.approx(failed.mean(), abs=0.05)


def test_saved_model_gives_identical_scores(parts: pd.DataFrame, tmp_path: Path) -> None:
    X, failed = parts[SIGNALS].fillna(0).to_numpy(), parts[FAILED].to_numpy()
    model = forest(0).fit(X, failed)
    save_model(model, {"name": "forest"}, tmp_path / "m")
    loaded, record = load_model(tmp_path / "m")
    np.testing.assert_array_equal(loaded.predict_proba(X), model.predict_proba(X))
    assert record["name"] == "forest"


def test_altered_or_missing_model_is_refused(tmp_path: Path) -> None:
    with pytest.raises(RegistryError, match="no saved model"):
        load_model(tmp_path)
    save_model(forest(0), {}, tmp_path)
    with (tmp_path / "model.joblib").open("ab") as file:
        file.write(b"x")
    with pytest.raises(RegistryError, match="checksum"):
        load_model(tmp_path)


def test_holdout_results_cannot_influence_the_model(parts: pd.DataFrame) -> None:
    flipped = parts.copy()
    flipped.loc[300:, FAILED] = ~flipped.loc[300:, FAILED]
    model = candidates(0)["logistic_regression"]
    X = parts[SIGNALS].to_numpy()
    _, first, threshold = score_holdout("m", model, parts, SMALL)
    _, second, other = score_holdout("m", model, flipped, SMALL)
    np.testing.assert_array_equal(first.predict_proba(X), second.predict_proba(X))
    assert threshold == other


@pytest.fixture
def project(parts: pd.DataFrame, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("MQI_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("MQI_ARTIFACTS_DIR", str(tmp_path / "artifacts"))
    write_table(parts, parts_path(tmp_path / "data"))
    monkeypatch.setattr(selection, "Protocol", lambda **_options: SMALL)
    quick = candidates(0)["logistic_regression"]
    monkeypatch.setattr(selection, "candidates", lambda _seed: dict.fromkeys(candidates(0), quick))
    return tmp_path / "artifacts"


def test_stages_run_in_order_and_the_holdout_only_once(
    project: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert selection.main(["candidates", "--jobs", "1"]) == 0
    assert "chosen by the rule: None" in capsys.readouterr().out  # three shuffles prove nothing
    model = ["--model", "logistic_regression"]
    assert selection.main(["calibration", *model, "--jobs", "1"]) == 0
    result = json.loads((project / "runs" / "calibration.json").read_text(encoding="utf-8"))
    plain = Manifest.load(project / "runs" / "candidate_logistic_regression.json")
    better = result["stratified"]["brier"]["value"] <= plain.stratified["brier"].value
    kept = result["pr_auc_change"]["value"] >= -0.01
    assert result["use_calibration"] == (better and kept)

    assert selection.main(["holdout", *model]) == 0
    record = json.loads((project / "runs" / "holdout.json").read_text(encoding="utf-8"))
    assert record["chosen"] == "logistic_regression"
    assert set(record["results"]) == {
        "chosen",
        "baseline_no_skill",
        "baseline_time_only",
        "baseline_logistic_regression",
        "baseline_random_forest",
    }
    assert load_model(project / "models" / "chosen")[1]["inputs"] == SIGNALS
    capsys.readouterr()
    assert selection.main(["holdout", *model]) == 1
    assert "already been scored" in capsys.readouterr().err


def test_imbalance_stage_compares_with_doing_nothing(
    project: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    both = imbalance_options(0)["lightgbm"]
    monkeypatch.setattr(
        selection,
        "imbalance_options",
        lambda _seed: {"lightgbm": {name: both[name] for name in ("none", "class_weights")}},
    )
    assert selection.main(["imbalance", "--jobs", "1"]) == 0
    record = json.loads((project / "runs" / "imbalance.json").read_text(encoding="utf-8"))
    changes = record["results"]["lightgbm"]
    assert changes["none"]["pr_auc_change"]["value"] == 0
    assert changes["class_weights"]["pr_auc_change"]["value"] != 0


def test_model_must_be_named_for_later_stages() -> None:
    with pytest.raises(SystemExit):
        selection.main(["holdout"])
