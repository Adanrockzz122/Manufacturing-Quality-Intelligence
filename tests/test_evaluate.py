"""The leakage tests from docs/TESTING.md, and the protocol as a whole."""

import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from sklearn.pipeline import Pipeline

from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path, write_table
from mqi.data.synthetic import synthetic_parts
from mqi.models import __main__ as command
from mqi.models.baselines import baselines
from mqi.models.evaluate import best_threshold, evaluate, permutation_p
from mqi.models.manifest import Manifest, Protocol
from mqi.models.metrics import Estimate, mcc
from mqi.models.split import repeated_stratified
from mqi.models.train import advantage, assess, inputs_for

SMALL = Protocol(
    holdout_share=0.2,
    windows=2,
    first_train_share=0.5,
    folds=3,
    repeats=2,
    resamples=50,
    permutations=19,
    seed=0,
)


@pytest.fixture(scope="module")
def parts() -> pd.DataFrame:
    return synthetic_parts(400, seed=2)


@pytest.fixture
def logistic() -> Pipeline:
    return baselines(seed=0)["logistic_regression"]


def arrays(parts: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    return parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()


@pytest.mark.parametrize("decimals", [1, 8])
def test_best_threshold_beats_every_other(decimals: int) -> None:
    rng = np.random.default_rng(5)
    failed = rng.random(200) < 0.1
    score = rng.normal(failed * 1.0).round(decimals)
    best = mcc(failed, score >= best_threshold(failed, score))
    assert best == pytest.approx(max(mcc(failed, score >= t) for t in score))


def test_useless_scores_flag_nothing() -> None:
    failed = np.array([True, False, False, False])
    assert best_threshold(failed, np.full(4, 0.2)) == float("inf")
    assert best_threshold(failed, np.array([0.1, 0.2, 0.2, 0.2])) == float("inf")


def test_planted_signal_is_learned(parts: pd.DataFrame, logistic: Pipeline) -> None:
    X, failed = arrays(parts)
    result = evaluate(logistic, X, failed, repeated_stratified(failed, 5, 2, 0), seed=0)
    assert result.metrics["roc_auc"].low > 0.6
    assert result.metrics["pr_auc"].low > failed.mean()
    assert result.scores.shape == (2, len(parts))


def test_random_results_score_at_chance(parts: pd.DataFrame, logistic: Pipeline) -> None:
    """Choosing 40 of 590 signals before splitting would score far above chance here."""
    X, failed = arrays(parts)
    rng = np.random.default_rng(0)
    aucs = []
    for seed in range(8):
        shuffled = rng.permutation(failed)
        splits = repeated_stratified(shuffled, 5, 1, seed)
        result = evaluate(logistic, X, shuffled, splits, seed=seed, resamples=10)
        aucs.append(result.metrics["roc_auc"].value)
    assert np.mean(aucs) == pytest.approx(0.5, abs=0.05)


def test_selecting_signals_before_splitting_would_be_caught(
    parts: pd.DataFrame, logistic: Pipeline
) -> None:
    """Proof that the test above can fail: make the mistake on purpose."""
    X, failed = arrays(parts)
    shuffled = np.random.default_rng(0).permutation(failed)
    leaked = logistic[:-1].fit_transform(X, shuffled)
    splits = repeated_stratified(shuffled, 5, 1, 0)
    result = evaluate(logistic[-1], leaked, shuffled, splits, seed=0, resamples=10)
    assert result.metrics["roc_auc"].value > 0.7


@pytest.mark.parametrize("name", ["logistic_regression", "random_forest"])
def test_one_part_scores_the_same_alone_or_in_a_batch(parts: pd.DataFrame, name: str) -> None:
    X, failed = arrays(parts)
    model = baselines(seed=0)[name].fit(X[:300], failed[:300])
    batch = model.predict_proba(X[300:310])
    alone = np.vstack([model.predict_proba(X[[i]]) for i in range(300, 310)])
    np.testing.assert_allclose(alone, batch)


def test_models_never_see_time_or_part_number(parts: pd.DataFrame) -> None:
    """Changing both must change nothing, as long as the order and the holdout stay."""
    moved = parts.assign(part_id=0)
    moved[TESTED_AT] += pd.Timedelta(days=9)
    model = baselines(seed=0)["logistic_regression"]
    first, second = (assess("m", model, table, SMALL) for table in (parts, moved))
    assert first.stratified == second.stratified
    assert first.later_production == second.later_production


def test_holdout_cannot_influence_development_results(parts: pd.DataFrame) -> None:
    changed = parts.copy()
    changed.loc[320:, SIGNALS] = 0.0
    changed.loc[320:, FAILED] = ~changed.loc[320:, FAILED]
    model = baselines(seed=0)["logistic_regression"]
    first, second = (assess("m", model, table, SMALL) for table in (parts, changed))
    assert first.data["development_parts"] <= 320
    assert first.stratified == second.stratified
    assert first.permutation_p == second.permutation_p


def test_parallel_runs_give_identical_results(parts: pd.DataFrame, logistic: Pipeline) -> None:
    X, failed = arrays(parts)
    splits = repeated_stratified(failed, 3, 2, 0)
    one, two = (
        evaluate(logistic, X, failed, splits, seed=0, resamples=20, n_jobs=n) for n in (1, 2)
    )
    np.testing.assert_array_equal(one.scores, two.scores)
    assert one.metrics == two.metrics


def test_permutation_test_finds_the_planted_signal(parts: pd.DataFrame, logistic: Pipeline) -> None:
    X, failed = arrays(parts)
    split = repeated_stratified(failed, 3, 1, 0)[0]
    assert permutation_p(logistic, X, failed, split, permutations=19, seed=0) == 0.05


def test_permutation_test_is_fair_on_noise(parts: pd.DataFrame, logistic: Pipeline) -> None:
    """Any single noise run can look significant, so check the average over ten."""
    X, failed = arrays(parts)
    p_values = []
    for seed in range(10):
        noise = np.random.default_rng(seed).permutation(failed)
        split = repeated_stratified(noise, 3, 1, seed)[0]
        p_values.append(permutation_p(logistic, X, noise, split, permutations=19, seed=seed))
    assert 0.25 < np.mean(p_values) < 0.75


def early_failures(parts: pd.DataFrame) -> pd.DataFrame:
    """Failures depend only on time, and S002 follows time. No signal has real skill."""
    failed = np.zeros(len(parts), dtype=bool)
    failed[np.random.default_rng(0).choice(130, size=40, replace=False)] = True
    noise = np.random.default_rng(1).normal(size=len(parts))
    return parts.assign(failed=failed, S001=noise)


def test_recognising_the_date_is_not_skill(parts: pd.DataFrame, logistic: Pipeline) -> None:
    """The trap that D-012 exists for: good overall scores, nothing within periods."""
    X, failed = arrays(early_failures(parts))
    splits = repeated_stratified(failed, 5, 1, 0)
    metrics = evaluate(logistic, X, failed, splits, seed=0, resamples=50).metrics
    assert metrics["roc_auc"].low > 0.6
    assert metrics["roc_auc_within_periods"].low < 0.55
    assert permutation_p(logistic, X, failed, splits[0], permutations=19, seed=0) > 0.05


def test_time_only_baseline_learns_the_date(parts: pd.DataFrame) -> None:
    table = early_failures(parts).iloc[:200]
    model = baselines(0)["time_only"]
    X = inputs_for("time_only", table)
    assert X.shape == (200, 1)
    failed = table[FAILED].to_numpy()
    result = evaluate(model, X, failed, repeated_stratified(failed, 5, 1, 0), seed=0, resamples=20)
    assert result.metrics["roc_auc"].value > 0.6


def test_advantage_over_time_alone(parts: pd.DataFrame) -> None:
    models = baselines(0)
    signal, time = (
        assess(n, models[n], parts, SMALL) for n in ("logistic_regression", "time_only")
    )
    assert advantage(signal, over=time).value > 0.1
    assert advantage(time, over=time) == Estimate(0, 0, 0)
    other = assess("time_only", models["time_only"], synthetic_parts(400, seed=9), SMALL)
    with pytest.raises(ValueError, match="same data"):
        advantage(signal, over=other)


def test_model_without_skill_is_never_significant(parts: pd.DataFrame) -> None:
    """It ignores the signals, so shuffling them cannot change its score."""
    X, failed = arrays(parts)
    # Uneven folds: 40 failures do not divide equally by 3.
    split = repeated_stratified(failed, 3, 1, 0)[0]
    model = baselines(seed=0)["no_skill"]
    assert permutation_p(model, X, failed, split, permutations=19, seed=0) == 1


def test_overlapping_test_parts_are_rejected(parts: pd.DataFrame, logistic: Pipeline) -> None:
    X, failed = arrays(parts)
    [repeat] = repeated_stratified(failed, 3, 1, 0)
    with pytest.raises(ValueError, match="twice"):
        evaluate(logistic, X, failed, [[repeat[0], repeat[0]]], seed=0)
    with pytest.raises(ValueError, match="same parts"):
        evaluate(logistic, X, failed, [repeat, repeat[:1]], seed=0)


@pytest.fixture
def project(parts: pd.DataFrame, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A project folder holding synthetic parts, with a quick protocol."""
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("MQI_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("MQI_ARTIFACTS_DIR", str(tmp_path / "artifacts"))
    write_table(parts, parts_path(tmp_path / "data"))
    monkeypatch.setattr(command, "Protocol", lambda *_args, **_options: SMALL)
    models = baselines(0)
    del models["random_forest"]
    monkeypatch.setattr(command, "baselines", lambda _seed: models)
    return tmp_path


def test_command_writes_a_manifest_that_reproduces(
    project: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert command.main(["--jobs", "1"]) == 0
    assert "permutation p" in capsys.readouterr().out
    path = project / "artifacts" / "runs" / "logistic_regression.json"
    assert Manifest.load(path).protocol == SMALL
    assert command.main(["--reproduce", str(path), "--jobs", "1"]) == 0
    assert "identical results" in capsys.readouterr().out

    content = json.loads(path.read_text(encoding="utf-8"))
    content["stratified"]["pr_auc"]["value"] += 0.01
    path.write_text(json.dumps(content), encoding="utf-8")
    assert command.main(["--reproduce", str(path), "--jobs", "1"]) == 1
    assert "RESULTS DIFFER" in capsys.readouterr().out


def test_candidates_are_reproduced_as_candidates(
    project: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """Baselines and candidates share names, but are different models."""
    assert command.main(["--jobs", "1"]) == 0
    runs = project / "artifacts" / "runs"
    path = runs / "candidate_logistic_regression.json"
    (runs / "logistic_regression.json").rename(path)
    other = {"logistic_regression": baselines(0)["no_skill"]}
    monkeypatch.setattr(command, "candidates", lambda _seed: other)
    assert command.main(["--reproduce", str(path), "--jobs", "1"]) == 1
    same = {"logistic_regression": baselines(0)["logistic_regression"]}
    monkeypatch.setattr(command, "candidates", lambda _seed: same)
    assert command.main(["--reproduce", str(path), "--jobs", "1"]) == 0
    assert "identical results" in capsys.readouterr().out


def test_reproducing_on_other_data_is_refused(
    project: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    command.main(["--jobs", "1"])
    write_table(synthetic_parts(400, seed=3), parts_path(project / "data"))
    path = project / "artifacts" / "runs" / "no_skill.json"
    assert command.main(["--reproduce", str(path)]) == 1
    assert "not the data used" in capsys.readouterr().err


def test_missing_data_is_explained(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("MQI_DATA_DIR", raising=False)
    assert command.main([]) == 1
    assert "python -m mqi.data" in capsys.readouterr().err
