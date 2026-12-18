"""A model declines parts unlike anything it learned from, and few others."""

import numpy as np
import pandas as pd

from mqi.analytics.decline import RATE, declined
from mqi.data.columns import FAILED, PART_ID


def _parts(shift: float) -> pd.DataFrame:
    rng = np.random.default_rng(3)
    shared = rng.normal(size=(1200, 1))
    values = shared + rng.normal(scale=0.5, size=(1200, 6))
    # The later parts are scored and the first 800 learned from. The shift breaks the way the
    # signals move together, which no part the model learned from did.
    values[800:, :3] += shift
    values[800:, 3:] -= shift
    frame = pd.DataFrame(values, columns=[f"S{i:03d}" for i in range(6)])
    frame[PART_ID] = np.arange(1, 1201)
    frame[FAILED] = rng.random(1200) < 0.07
    return frame


def _scores() -> pd.DataFrame:
    return pd.DataFrame({PART_ID: np.arange(801, 1201), "scored_by": "holdout"})


def test_parts_like_the_training_ones_are_declined_about_as_often_as_planned() -> None:
    found = declined(_parts(0), _scores(), [f"S{i:03d}" for i in range(6)], {"holdout": 800})
    share = found["groups"][0]["declined"] / 400
    assert found["rate"] == RATE
    assert share < 0.12  # planned 5%, with room for 400 parts


def test_parts_from_a_shifted_process_are_declined() -> None:
    found = declined(_parts(2), _scores(), [f"S{i:03d}" for i in range(6)], {"holdout": 800})
    assert found["groups"][0]["declined"] > 0.95 * 400


def test_the_holdout_results_are_not_read() -> None:
    found = declined(_parts(0), _scores(), [f"S{i:03d}" for i in range(6)], {"holdout": 800})
    assert found["groups"][0]["failures_declined"] is None
    assert found["groups"][0]["failures_accepted"] is None
