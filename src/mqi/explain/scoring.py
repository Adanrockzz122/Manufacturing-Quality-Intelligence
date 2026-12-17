"""Score and explain every part that the scoring model was not trained on."""

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, clone

from mqi.data.columns import FAILED, PART_ID, SIGNALS, TESTED_AT
from mqi.explain.contributions import explain
from mqi.models.manifest import Protocol
from mqi.models.split import expanding_windows, holdout_start

TOP = 10


@dataclass(frozen=True)
class ScoredParts:
    """One row per scored part, and its largest contributions in long form."""

    scores: pd.DataFrame
    contributions: pd.DataFrame


def score_parts(
    parts: pd.DataFrame, protocol: Protocol, model: BaseEstimator, chosen: BaseEstimator
) -> ScoredParts:
    """Replay how parts would have been scored, always by a model fitted on earlier parts.

    The later windows of development are scored by refitting the unfitted `model`, and the
    holdout by the final `chosen` model. Parts in the first training window are not scored.
    """
    X, failed = parts[SIGNALS].to_numpy(), parts[FAILED].to_numpy()
    end = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    [windows] = expanding_windows(failed[:end], protocol.windows, protocol.first_train_share)
    runs = [
        (f"window_{number}", clone(model).fit(X[train], failed[train]), train, test)
        for number, (train, test) in enumerate(windows, start=1)
    ]
    runs.append(("holdout", chosen, np.arange(end), np.arange(end, len(parts))))

    scores, contributions = [], []
    for name, fitted, train, test in runs:
        explanation = explain(fitted, X[train], X[test])
        ids = parts[PART_ID].to_numpy()[test]
        table = pd.DataFrame(
            {
                PART_ID: ids,
                "scored_by": name,
                "risk": fitted.predict_proba(X[test])[:, 1],
                "raw_score": explanation.contributions.sum(axis=1) + explanation.base_value,
                "base_value": explanation.base_value,
            }
        )
        # Ranks compare parts scored by the same model, since models differ in level.
        table["risk_rank"] = table["risk"].rank(ascending=False, method="first").astype(int)
        scores.append(table)
        contributions.append(_largest(explanation.contributions, ids))
    return ScoredParts(
        pd.concat(scores, ignore_index=True), pd.concat(contributions, ignore_index=True)
    )


def _largest(contributions: pd.DataFrame, part_ids: np.ndarray) -> pd.DataFrame:
    """The biggest contributions of each part, largest first."""
    values = contributions.to_numpy()
    order = np.argsort(-np.abs(values), axis=1, kind="stable")[:, :TOP]
    return pd.DataFrame(
        {
            PART_ID: np.repeat(part_ids, order.shape[1]),
            "position": np.tile(np.arange(1, order.shape[1] + 1), len(part_ids)),
            "signal": contributions.columns.to_numpy()[order].ravel(),
            "contribution": np.take_along_axis(values, order, axis=1).ravel(),
        }
    )
