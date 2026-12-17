"""Rank parts for inspection and say what a given capacity would find."""

import numpy as np
import pandas as pd


def inspection_queue(risk: pd.Series) -> pd.DataFrame:
    """Order parts from highest to lowest risk. Ties keep the order they were made in."""
    ordered = risk.sort_values(ascending=False, kind="stable")
    return pd.DataFrame({"risk": ordered, "rank": np.arange(1, len(ordered) + 1)})


def capacity_curve(risk: np.ndarray, failed: np.ndarray | None = None) -> pd.DataFrame:
    """For each number of inspections: expected failures found, and actual ones if known.

    The expected number is the sum of the risks, so it is only as good as the calibration.
    """
    order = np.argsort(-risk, kind="stable")
    curve = pd.DataFrame(
        {
            "inspected": np.arange(1, len(risk) + 1),
            "expected_found": np.cumsum(risk[order]),
            "found_at_random": np.arange(1, len(risk) + 1) * risk.mean(),
        }
    )
    if failed is not None:
        curve["actually_found"] = np.cumsum(failed[order])
    return curve
