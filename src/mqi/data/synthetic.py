"""Generated parts with the same layout as SECOM, for tests only.

Nothing here is based on SECOM values, and no claim about model quality may use it.
"""

import numpy as np
import pandas as pd

from mqi.data.columns import COLUMNS, FAILED, PART_ID, SIGNALS, TESTED_AT

# Each planted signal has one known property, so tests know the right answer.
PREDICTIVE = "S001"
DRIFTING = "S002"
CONSTANT = "S003"
MOSTLY_MISSING = "S004"
DUPLICATED, DUPLICATE = "S005", "S006"

FAILURE_RATE = 0.1
MISSING_RATE = 0.05


def synthetic_parts(n_parts: int = 400, seed: int = 0) -> pd.DataFrame:
    """Generate parts in time order. Failures are spread evenly over time."""
    rng = np.random.default_rng(seed)
    failed = np.zeros(n_parts, dtype=bool)
    failed[rng.choice(n_parts, size=round(n_parts * FAILURE_RATE), replace=False)] = True

    signals = pd.DataFrame(rng.normal(size=(n_parts, len(SIGNALS))), columns=SIGNALS)
    signals = signals.mask(rng.random(signals.shape) < MISSING_RATE)
    signals[PREDICTIVE] = rng.normal(size=n_parts) + 2.0 * failed
    signals[DRIFTING] = np.linspace(0, 3, n_parts) + rng.normal(scale=0.1, size=n_parts)
    signals[CONSTANT] = 100.0
    signals[MOSTLY_MISSING] = signals[MOSTLY_MISSING].mask(rng.random(n_parts) < 0.9)
    signals[DUPLICATE] = signals[DUPLICATED]

    minutes = rng.integers(0, 120, size=n_parts).cumsum()
    identity = pd.DataFrame(
        {
            PART_ID: np.arange(1, n_parts + 1, dtype="int32"),
            TESTED_AT: (pd.Timestamp("2000-01-01") + pd.to_timedelta(minutes, unit="min")).astype(
                "datetime64[us]"
            ),
            FAILED: failed,
        }
    )
    return pd.concat([identity, signals], axis=1)[COLUMNS]
