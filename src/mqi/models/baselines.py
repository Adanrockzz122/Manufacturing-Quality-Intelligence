"""Simple models that anything more complex has to beat."""

from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import SplineTransformer

from mqi.features.steps import Preparation

# The only model that is given the time instead of the signals.
TIME_ONLY = "time_only"

# UCI's published baselines also keep 40 signals.
N_SELECTED = 40


def baselines(seed: int) -> dict[str, Pipeline]:
    """Unfitted baseline models by name."""
    return {
        "no_skill": Pipeline([("model", DummyClassifier(strategy="prior"))]),
        TIME_ONLY: Pipeline(
            [
                # A smooth curve of failure rate over time, held level beyond the known range.
                ("curve", SplineTransformer(n_knots=6, extrapolation="constant")),
                ("model", LogisticRegression(max_iter=2000)),
            ]
        ),
        "logistic_regression": Pipeline(
            [
                *Preparation(scale=True, keep=N_SELECTED).steps(),
                ("model", LogisticRegression(max_iter=2000)),
            ]
        ),
        "random_forest": Pipeline(
            [
                *Preparation().steps(),
                (
                    "model",
                    RandomForestClassifier(n_estimators=100, min_samples_leaf=5, random_state=seed),
                ),
            ]
        ),
    }
