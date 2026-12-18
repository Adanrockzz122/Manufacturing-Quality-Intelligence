"""Parts the model has no basis to score: unlike anything it learned from.

The distance takes in all families of signals at once, measured against the parts each scoring
model was fitted on. Its limit comes from training parts left out while learning, so about 5% of
parts like the training ones are declined by chance. Nothing here reads a result.
"""

from typing import Any

import numpy as np
import pandas as pd

from mqi.analytics.multivariate import learn, left_out_distances, limit_from
from mqi.data.columns import FAILED, PART_ID

RATE = 0.05


def declined(
    parts: pd.DataFrame, scores: pd.DataFrame, stand_ins: list[str], training: dict[str, int]
) -> dict[str, Any]:
    """For every scored part: how unlike its model's training parts it is, as a multiple of the
    limit. `training` says how many of the first parts each scoring model learned from."""
    position = {p: i for i, p in enumerate(parts[PART_ID].tolist())}
    rows, groups = [], []
    for name, group in scores.groupby("scored_by", sort=False):
        learned_from = training[str(name)]
        values = parts[stand_ins].to_numpy(dtype=float)
        seen = values[:learned_from]
        known = np.isfinite(seen).mean(axis=0) > 0.5
        low, high = np.nanquantile(seen[:, known], [0.25, 0.75], axis=0)
        used = np.flatnonzero(known)[high > low]
        model = learn(seen[:, used])
        limit = limit_from(left_out_distances(seen[:, used]), RATE)
        at = np.array([position[p] for p in group[PART_ID]])
        distance = model.distance(values[at][:, used]) / limit
        rows += [
            {"part": int(p), "distance": round(float(d), 4), "declined": bool(d > 1)}
            for p, d in zip(group[PART_ID], distance, strict=True)
        ]
        failed = parts[FAILED].to_numpy()[at]
        is_holdout = name == "holdout"
        groups.append(
            {
                "scored_by": str(name),
                "parts": len(at),
                "declined": int((distance > 1).sum()),
                # The holdout's results are not read: it was scored once, for one purpose.
                "failures_declined": None if is_holdout else int(failed[distance > 1].sum()),
                "failures_accepted": None if is_holdout else int(failed[distance <= 1].sum()),
            }
        )
    return {"rate": RATE, "groups": groups, "parts": rows}
