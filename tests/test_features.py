import numpy as np
import pandas as pd
import pytest
from sklearn.pipeline import Pipeline

from mqi.data import synthetic
from mqi.data.columns import FAILED, SIGNALS
from mqi.data.synthetic import synthetic_parts
from mqi.features.filters import RedundantSignalFilter, SparseSignalFilter
from mqi.features.steps import Preparation
from mqi.models import ablation
from mqi.models.manifest import Protocol

EVERYTHING = Preparation(
    max_missing=0.5, missing_flags=True, redundancy=0.95, by_rank=True, keep=20, scale=True
)


@pytest.fixture(scope="module")
def parts() -> pd.DataFrame:
    return synthetic_parts(300, seed=5)


def test_sparse_filter_drops_only_mostly_empty_signals(parts: pd.DataFrame) -> None:
    kept = SparseSignalFilter(0.5).fit(parts[SIGNALS].to_numpy()).get_support()
    dropped = [s for s, keep in zip(SIGNALS, kept, strict=True) if not keep]
    assert dropped == [synthetic.MOSTLY_MISSING]


def test_redundant_filter_keeps_the_first_of_each_group() -> None:
    rng = np.random.default_rng(0)
    a, b = rng.normal(size=(2, 200))
    X = np.column_stack([a, b, np.exp(a), -b, rng.normal(size=200)])
    fitted = RedundantSignalFilter(0.95).fit(X)
    assert fitted.get_support().tolist() == [True, True, False, False, True]
    assert fitted.transform(X).shape == (200, 3)


def test_minimum_preparation_is_complete_and_varies(parts: pd.DataFrame) -> None:
    ready = Pipeline(Preparation().steps()).fit_transform(parts[SIGNALS].to_numpy())
    assert np.isfinite(ready).all()
    assert (ready.std(axis=0) > 0).all()


def test_missing_flags_add_columns(parts: pd.DataFrame) -> None:
    X = parts[SIGNALS].to_numpy()
    plain = Pipeline(Preparation().steps()).fit_transform(X)
    flagged = Pipeline(Preparation(missing_flags=True).steps()).fit_transform(X)
    assert flagged.shape[1] > plain.shape[1]


@pytest.mark.parametrize("preparation", [Preparation(), EVERYTHING], ids=["minimum", "everything"])
def test_one_part_is_prepared_the_same_alone_or_in_a_batch(
    parts: pd.DataFrame, preparation: Preparation
) -> None:
    X, failed = parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()
    steps = Pipeline(preparation.steps()).fit(X[:250], failed[:250])
    alone = np.vstack([steps.transform(X[[i]]) for i in range(250, 260)])
    np.testing.assert_allclose(alone, steps.transform(X[250:260]))


def test_nothing_is_learned_from_parts_being_scored(parts: pd.DataFrame) -> None:
    X, failed = parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()
    steps = Pipeline(EVERYTHING.steps()).fit(X[:250], failed[:250])
    before = steps.transform(X[250:260])
    steps.transform(X[260:] * 100)
    np.testing.assert_array_equal(steps.transform(X[250:260]), before)


def test_signal_missing_from_a_whole_fold_is_handled(parts: pd.DataFrame) -> None:
    X = parts[SIGNALS].to_numpy().copy()
    X[:250, 50] = np.nan
    steps = Pipeline(Preparation().steps()).fit(X[:250])
    assert np.isfinite(steps.transform(X[250:])).all()


def test_ablation_compares_each_change_with_its_reference(
    parts: pd.DataFrame, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(ablation, "CHANGES", {"keep_20": {"keep": 20}})
    protocol = Protocol(folds=3, repeats=2, resamples=20, seed=0)
    results = ablation.ablate(parts, protocol)["results"]
    assert set(results) == {"logistic_regression", "random_forest"}
    for model in results.values():
        assert model["reference"]["pr_auc_change"] == {"value": 0, "low": 0, "high": 0}
        assert model["keep_20"]["pr_auc_change"]["value"] != 0
    assert "keep_20" in capsys.readouterr().out
