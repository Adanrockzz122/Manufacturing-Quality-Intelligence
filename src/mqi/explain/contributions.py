"""How much each signal moved each part's score, using SHAP.

Contributions are in the model's own units, before any calibration: probability for a
random forest, log-odds for LightGBM and logistic regression. They explain why the model
scored a part as it did. They do not show what made the part fail.
"""

from dataclasses import dataclass

import numpy as np
import pandas as pd
import shap
from lightgbm import LGBMClassifier
from sklearn.base import BaseEstimator, clone
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV
from sklearn.pipeline import Pipeline

from mqi.data.columns import SIGNALS
from mqi.models.split import Repeat

BACKGROUND_PARTS = 200


@dataclass(frozen=True)
class Explanation:
    """One row per part and one column per signal the model uses."""

    contributions: pd.DataFrame
    base_value: float
    scale: str

    @property
    def importance(self) -> pd.Series:
        """Average size of each signal's contribution, largest first."""
        return self.contributions.abs().mean().sort_values(ascending=False)


def explain(fitted: BaseEstimator, X_background: np.ndarray, X: np.ndarray) -> Explanation:
    """Explain the scores of X. Contributions plus the base value give the model's output.

    A calibrated model holds several models, each fitted on a different part of the data,
    and averages them. Their explanations are averaged in the same way, before calibration.
    """
    if isinstance(fitted, CalibratedClassifierCV):
        members = [
            explain(member.estimator, X_background, X) for member in fitted.calibrated_classifiers_
        ]
        # A signal that one member dropped contributed nothing to that member's score.
        used = [s for s in SIGNALS if any(s in m.contributions for m in members)]
        place = {signal: column for column, signal in enumerate(used)}
        total = np.zeros((len(X), len(used)))
        for member in members:
            columns = [place[str(signal)] for signal in member.contributions]
            total[:, columns] += member.contributions.to_numpy()
        base = float(np.mean([m.base_value for m in members]))
        average = pd.DataFrame(total / len(members), columns=used)
        return Explanation(average, base, members[0].scale)
    pipeline: Pipeline = fitted.best_estimator_ if isinstance(fitted, GridSearchCV) else fitted
    return _explain_pipeline(pipeline, X_background, X)


def _explain_pipeline(pipeline: Pipeline, X_background: np.ndarray, X: np.ndarray) -> Explanation:
    preparation, model = pipeline[:-1], pipeline[-1]
    names = preparation.get_feature_names_out(SIGNALS)
    ready = preparation.transform(X)
    if isinstance(model, LogisticRegression):
        background = preparation.transform(X_background[:BACKGROUND_PARTS])
        values = shap.LinearExplainer(model, background)(ready)
        contributions, base, scale = values.values, values.base_values, "log-odds"
    elif isinstance(model, RandomForestClassifier):
        values = shap.TreeExplainer(model)(ready, check_additivity=False)
        contributions, base = values.values[..., 1], values.base_values[..., 1]
        scale = "probability"
    elif isinstance(model, LGBMClassifier):
        # LightGBM computes the same exact SHAP values itself, many times faster for one part.
        with_base = np.asarray(model.booster_.predict(ready, pred_contrib=True))
        contributions, base, scale = with_base[:, :-1], with_base[:, -1], "log-odds"
    else:
        raise TypeError(f"no explainer for {type(model).__name__}")
    return Explanation(pd.DataFrame(contributions, columns=names), float(np.ravel(base)[0]), scale)


def stability(
    model: BaseEstimator, X: np.ndarray, failed: np.ndarray, repeat: Repeat, top: int = 10
) -> pd.DataFrame:
    """How consistently signals matter when the model is refitted on each training fold.

    A signal that is among the most important in only some folds should not be presented
    as a finding.
    """
    ranks: list[pd.Series] = []
    for train, test in repeat:
        fitted = clone(model).fit(X[train], failed[train])
        importance = explain(fitted, X[train], X[test]).importance
        ranks.append(importance.rank(ascending=False).rename(len(ranks)))
    table = pd.concat(ranks, axis=1)
    # A signal absent from a fold was dropped there, so it ranks behind all the others.
    table = table.fillna(len(table))
    return pd.DataFrame(
        {"folds_in_top": (table <= top).sum(axis=1), "median_rank": table.median(axis=1)}
    ).sort_values(["folds_in_top", "median_rank"], ascending=[False, True])
