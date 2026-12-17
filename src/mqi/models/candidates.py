"""Models that could be chosen, and ways to handle rare failures."""

from dataclasses import replace
from typing import Any

from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline as SamplingPipeline
from imblearn.under_sampling import RandomUnderSampler
from lightgbm import LGBMClassifier
from sklearn.base import BaseEstimator
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.pipeline import Pipeline

from mqi.features.steps import STANDARD

# Simplest first. The selection rule prefers the earlier of two similar models.
BY_SIMPLICITY = ("logistic_regression", "random_forest", "lightgbm")
LIGHTGBM_GRID = {"model__num_leaves": [3, 7], "model__n_estimators": [100, 300]}


def forest(seed: int, **options: Any) -> RandomForestClassifier:
    return RandomForestClassifier(
        n_estimators=100, min_samples_leaf=5, random_state=seed, **options
    )


def lightgbm(seed: int, **options: Any) -> LGBMClassifier:
    """Shallow, slow-learning and strongly regularised, because failures are few."""
    settings: dict[str, Any] = {
        "num_leaves": 4,
        "n_estimators": 200,
        "learning_rate": 0.03,
        "min_child_samples": 20,
        "reg_lambda": 10.0,
        "colsample_bytree": 0.3,
        "subsample": 0.8,
        "subsample_freq": 1,
        "random_state": seed,
        "n_jobs": 1,
        "deterministic": True,
        "force_row_wise": True,
        "verbose": -1,
    }
    return LGBMClassifier(**(settings | options))


def candidates(seed: int) -> dict[str, BaseEstimator]:
    """Unfitted candidates. Tuning happens inside whatever data they are fitted on."""
    return {
        "logistic_regression": Pipeline(
            [*replace(STANDARD, scale=True, keep=20).steps(), ("model", LogisticRegression())]
        ),
        "random_forest": Pipeline([*STANDARD.steps(), ("model", forest(seed))]),
        "lightgbm": GridSearchCV(
            Pipeline([*STANDARD.steps(), ("model", lightgbm(seed))]),
            LIGHTGBM_GRID,
            scoring="average_precision",
            cv=StratifiedKFold(3, shuffle=True, random_state=seed),
        ),
    }


def imbalance_options(seed: int) -> dict[str, dict[str, BaseEstimator]]:
    """Each tree model with every way of handling rare failures. `none` is the reference.

    Resampling is a pipeline step, so it changes training parts only, never scored ones.
    """
    balanced = {"class_weight": "balanced"}
    options: dict[str, dict[str, BaseEstimator]] = {}
    for name, build in (("random_forest", forest), ("lightgbm", lightgbm)):
        options[name] = {
            "none": Pipeline([*STANDARD.steps(), ("model", build(seed))]),
            "class_weights": Pipeline([*STANDARD.steps(), ("model", build(seed, **balanced))]),
            "undersampling": SamplingPipeline(
                [
                    *STANDARD.steps(),
                    ("resample", RandomUnderSampler(sampling_strategy=1 / 3, random_state=seed)),
                    ("model", build(seed)),
                ]
            ),
            "smote": SamplingPipeline(
                [
                    *STANDARD.steps(),
                    ("resample", SMOTE(sampling_strategy=1 / 3, random_state=seed)),
                    ("model", build(seed)),
                ]
            ),
        }
    return options


def calibrated(model: BaseEstimator, seed: int) -> CalibratedClassifierCV:
    """Map scores to probabilities with a sigmoid, learned on parts the model did not see."""
    folds = StratifiedKFold(5, shuffle=True, random_state=seed)
    return CalibratedClassifierCV(model, method="sigmoid", cv=folds)
