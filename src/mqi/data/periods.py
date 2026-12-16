"""Divide the timeline into periods, so that time can be told apart from other causes."""

import numpy as np

# Eight periods of the development parts: short enough for the failure rate to be roughly
# steady within one, long enough to contain several failures each.
N_PERIODS = 8


def time_blocks(n_parts: int, n_blocks: int = N_PERIODS) -> np.ndarray:
    """Label parts, already in time order, with equally sized consecutive blocks."""
    return np.arange(n_parts) * n_blocks // n_parts
