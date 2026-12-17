"""The timeline as it would have been seen, checkpoint by checkpoint, without looking ahead.

Everything at a checkpoint is worked out from a table that ends there. Later parts are not
hidden from the functions, they are never given to them.
"""

import os
from typing import Any

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

from mqi.analytics.compare import compare, expected_shifts
from mqi.analytics.events import dated_changes, group_events
from mqi.analytics.families import families
from mqi.analytics.onsets import changes_in_readings, measuring_plans
from mqi.data.columns import PART_ID, SIGNALS, TESTED_AT

FIRST = 294
STEP = 126
# The latest parts, compared with everything before them.
WINDOW = 196
REDRAWS = 100


def checkpoints(n_parts: int) -> list[int]:
    """How many parts are known at each checkpoint. The last one holds them all."""
    return [*range(min(FIRST, n_parts), n_parts, STEP), n_parts]


def known_at(parts: pd.DataFrame, n: int, seed: int) -> dict[str, Any]:
    """What could be said once the first `n` parts had been measured."""
    so_far = parts.iloc[:n].reset_index(drop=True)
    number, times = so_far[PART_ID].to_numpy(), so_far[TESTED_AT]
    values = so_far[SIGNALS].to_numpy(dtype=float)
    window = min(WINDOW, n // 3)
    reference, now = np.arange(n - window), np.arange(n - window, n)
    table = compare(values, reference, now)
    expected = expected_shifts(values, reference, now, seed, REDRAWS)
    groups = families(so_far, seed)
    stand_ins = [f["representative"] for f in groups]
    changes = dated_changes(
        changes_in_readings(so_far, seed, stand_ins, REDRAWS),
        measuring_plans(so_far, seed, SIGNALS, REDRAWS),
        groups,
    )
    return {
        "parts": n,
        "part": int(number[-1]),
        "date": times.iloc[-1].isoformat(),
        "window": window,
        "window_start": int(number[n - window]),
        "shifted": int(table["shifted"].sum()),
        "expected": None
        if expected is None
        else {"value": expected.value, "low": expected.low, "high": expected.high},
        "indices": [None if np.isnan(v) else round(float(v), 4) for v in table["index"]],
        "is_shifted": [bool(v) for v in table["shifted"]],
        "changes": len(changes),
        "events": [
            {
                "part": int(number[event["position"]]),
                "date": times.iloc[event["position"]].isoformat(),
                "families": event["families"],
                "limit": event["limit"],
            }
            for event in group_events(changes, seed)
        ],
    }


def replay_timeline(parts: pd.DataFrame, seed: int) -> list[dict[str, Any]]:
    jobs = max(1, (os.cpu_count() or 1) // 2)
    return list(
        Parallel(n_jobs=jobs)(delayed(known_at)(parts, n, seed) for n in checkpoints(len(parts)))
    )
