"""Divide parts into training and test sets without leaking the future.

Every function works on positions in a table that is already in time order.
"""

import itertools
import math

import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedKFold

Fold = tuple[np.ndarray, np.ndarray]
Repeat = list[Fold]


def holdout_start(tested_at: pd.Series, share: float) -> int:
    """Position of the first holdout part, for a holdout of about the given share.

    Parts tested at the same moment are never divided, so every development part was
    tested strictly before every holdout part.
    """
    if not 0 < share < 1:
        raise ValueError(f"holdout share must be between 0 and 1, got {share}")
    if not tested_at.is_monotonic_increasing:
        raise ValueError("parts must be in time order")
    start = len(tested_at) - math.ceil(len(tested_at) * share)
    times = tested_at.to_numpy()
    while start > 0 and times[start] == times[start - 1]:
        start -= 1
    if start == 0:
        raise ValueError("the holdout would contain every part")
    return start


def repeated_stratified(failed: np.ndarray, folds: int, repeats: int, seed: int) -> list[Repeat]:
    """Shuffled folds with equal failure rates. Every part is tested once per repeat."""
    blank = np.zeros(len(failed))
    return [
        list(StratifiedKFold(folds, shuffle=True, random_state=seed + repeat).split(blank, failed))
        for repeat in range(repeats)
    ]


def expanding_windows(failed: np.ndarray, windows: int, first_train_share: float) -> list[Repeat]:
    """Train on everything up to a point, test on the next window, then move forward."""
    n = len(failed)
    edges = np.linspace(round(n * first_train_share), n, windows + 1).round().astype(int)
    folds = [(np.arange(start), np.arange(start, end)) for start, end in itertools.pairwise(edges)]
    for number, (train, test) in enumerate(folds, start=1):
        for name, chosen in (("training", train), ("test", test)):
            if len(np.unique(failed[chosen])) < 2:
                raise ValueError(
                    f"the {name} part of window {number} has only one outcome; use fewer windows"
                )
    return [folds]
