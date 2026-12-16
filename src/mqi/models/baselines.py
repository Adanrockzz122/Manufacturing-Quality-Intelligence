"""Simple models that anything more complex has to beat."""

from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_selection import SelectKBest, VarianceThreshold, f_classif
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

# UCI's published baselines also keep 40 signals.
N_SELECTED = 40


def _cleaning() -> list[tuple[str, object]]:
    """Steps that learn from data, so they must be fitted inside each training fold."""
    return [
        # A signal can be empty within one fold. It is kept here and dropped as constant next.
        ("impute", SimpleImputer(strategy="median", keep_empty_features=True)),
        ("drop_constant", VarianceThreshold()),
    ]


def baselines(seed: int) -> dict[str, Pipeline]:
    """Unfitted baseline models by name."""
    return {
        "no_skill": Pipeline([("model", DummyClassifier(strategy="prior"))]),
        "logistic_regression": Pipeline(
            [
                *_cleaning(),
                ("scale", StandardScaler()),
                ("select", SelectKBest(f_classif, k=N_SELECTED)),
                ("model", LogisticRegression(max_iter=2000)),
            ]
        ),
        "random_forest": Pipeline(
            [
                *_cleaning(),
                (
                    "model",
                    RandomForestClassifier(n_estimators=100, min_samples_leaf=5, random_state=seed),
                ),
            ]
        ),
    }
