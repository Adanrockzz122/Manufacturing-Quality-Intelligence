import numpy as np
import pandas as pd
import pytest
from sklearn.dummy import DummyClassifier
from sklearn.pipeline import Pipeline

from mqi.data import synthetic
from mqi.data.columns import FAILED, SIGNALS
from mqi.data.synthetic import synthetic_parts
from mqi.explain.contributions import explain, stability
from mqi.models.candidates import candidates
from mqi.models.split import repeated_stratified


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
