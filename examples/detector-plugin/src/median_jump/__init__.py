"""How far the median moved, in spreads of the earlier readings."""

import numpy as np


def score(before: np.ndarray, now: np.ndarray) -> float:
    low, high = np.quantile(before, [0.25, 0.75])
    spread = (high - low) / 1.349 or 1.0
    return float(abs(np.median(now) - np.median(before)) / spread)
