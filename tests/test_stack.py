"""Prove that the pinned libraries work together, not just that they install."""

from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
import pandera.pandas as pa
import pytest
import shap
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

SEED = 42


@pytest.fixture(scope="module")
def data() -> tuple[pd.DataFrame, pd.Series]:
    """Generated rows with gaps, where only S001 carries signal."""
    rng = np.random.default_rng(SEED)
    X = pd.DataFrame(rng.normal(size=(600, 5)), columns=[f"S{i:03}" for i in range(1, 6)])
    failed = pd.Series((X["S001"] + rng.normal(scale=0.5, size=600) > 1).astype(int), name="failed")
    return X.mask(rng.random(X.shape) < 0.1), failed


def test_lightgbm_trains_reloads_and_is_explained(
    data: tuple[pd.DataFrame, pd.Series], tmp_path: Path
) -> None:
    X, y = data
    params = {"objective": "binary", "num_leaves": 7, "seed": SEED, "verbose": -1}
    model = lgb.train(params, lgb.Dataset(X[:400], y[:400]), num_boost_round=30)
    predicted = model.predict(X[400:])
    assert roc_auc_score(y[400:], predicted) > 0.8

    model.save_model(tmp_path / "model.txt")
    reloaded = lgb.Booster(model_file=tmp_path / "model.txt")
    np.testing.assert_allclose(reloaded.predict(X[400:]), predicted)

    explanation = shap.TreeExplainer(model)(X[400:])
    total = explanation.values.sum(axis=1) + explanation.base_values
    np.testing.assert_allclose(total, model.predict(X[400:], raw_score=True), atol=1e-6)
    assert np.abs(explanation.values).mean(axis=0).argmax() == 0


def test_logistic_regression_is_explained(data: tuple[pd.DataFrame, pd.Series]) -> None:
    X, y = data[0].fillna(0), data[1]
    model = LogisticRegression().fit(X, y)
    explanation = shap.LinearExplainer(model, X)(X)
    total = explanation.values.sum(axis=1) + explanation.base_values
    np.testing.assert_allclose(total, model.decision_function(X), atol=1e-6)


def test_parquet_round_trip_and_schema(
    data: tuple[pd.DataFrame, pd.Series], tmp_path: Path
) -> None:
    X, _ = data
    X.to_parquet(tmp_path / "x.parquet")
    restored = pd.read_parquet(tmp_path / "x.parquet")
    pd.testing.assert_frame_equal(restored, X)

    schema = pa.DataFrameSchema({"S001": pa.Column(float, pa.Check.lt(100), nullable=True)})
    schema.validate(restored)
    with pytest.raises(pa.errors.SchemaError):
        schema.validate(restored.assign(S001=1000.0))
