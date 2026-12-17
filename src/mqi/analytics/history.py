"""What was known about each signal before a period began, without looking ahead."""

import numpy as np
import pandas as pd
from scipy import stats

from mqi.analytics.monitoring import MATERIAL_SHIFT, stability_index
from mqi.data.columns import FAILED, PART_ID, SIGNALS
from mqi.data.periods import time_blocks

MIN_VALUES = 20
# A change this large in how often a signal is measured is worth naming.
MEASURING_CHANGE = 0.1
FAR = 3.0


def usual_before(parts: pd.DataFrame, signals: list[str] = SIGNALS) -> pd.DataFrame:
    """Level and spread of passed parts from earlier periods only, in long form.

    Empty where fewer than MIN_VALUES earlier parts have a value.
    """
    periods = time_blocks(len(parts))
    passed = ~parts[FAILED].to_numpy()
    frames = []
    for period in np.unique(periods):
        earlier = parts.loc[(periods < period) & passed, signals]
        enough = earlier.notna().sum() >= MIN_VALUES
        middle = earlier.quantile(0.75) - earlier.quantile(0.25)
        frame = pd.DataFrame(
            {
                "usual_level": earlier.median().where(enough),
                "usual_spread": (middle / 1.349).where(enough),
            },
            dtype=float,
        )
        frames.append(frame.rename_axis("signal").reset_index().assign(period=int(period)))
    return pd.concat(frames, ignore_index=True)


def split_shift(before: np.ndarray, now: np.ndarray, tests: int) -> tuple[float | None, bool, bool]:
    """How far the readings moved by themselves, whether they shifted, and whether measuring did.

    The test on readings allows for the number of signals tested (Bonferroni), as the published
    check in docs/ANALYTICS.md does.
    """
    measuring = abs(np.isnan(now).mean() - np.isnan(before).mean()) > MEASURING_CHANGE
    earlier, later = before[~np.isnan(before)], now[~np.isnan(now)]
    if len(earlier) < MIN_VALUES or len(later) < MIN_VALUES:
        return None, False, bool(measuring)
    index, p = stability_index(earlier, later)
    return index, bool(index > MATERIAL_SHIFT and p < 0.05 / tests), bool(measuring)


def shift_kinds(parts: pd.DataFrame, signals: list[str] = SIGNALS) -> pd.DataFrame:
    """For each signal and period after the first: a change in readings, in measuring, or both."""
    periods = time_blocks(len(parts))
    values = parts[signals].to_numpy(dtype=float)
    n = len(signals)
    rows = [
        (signal, int(period), *split_shift(column[periods < period], column[periods == period], n))
        for period in np.unique(periods)[1:]
        for signal, column in zip(signals, values.T, strict=True)
    ]
    names = ["signal", "period", "readings_index", "readings_shifted", "measuring_changed"]
    return pd.DataFrame(rows, columns=names)


def part_summary(parts: pd.DataFrame, usual: pd.DataFrame) -> pd.DataFrame:
    """How many signals of each part were measured, and how many sat far from usual at the time."""
    periods = time_blocks(len(parts))
    signals = list(dict.fromkeys(usual["signal"]))
    values = parts[signals].to_numpy(dtype=float)
    far = np.full(len(parts), np.nan)
    for period, group in usual.groupby("period"):
        known = group.set_index("signal").loc[signals]
        spread = known["usual_spread"].to_numpy(dtype=float)
        comparable = spread > 0
        if not comparable.any():
            continue
        chosen = periods == period
        distance = np.abs(
            (values[chosen][:, comparable] - known["usual_level"].to_numpy()[comparable])
            / spread[comparable]
        )
        far[chosen] = (distance > FAR).sum(axis=1)
    return pd.DataFrame(
        {
            PART_ID: parts[PART_ID],
            "measured": np.isfinite(values).sum(axis=1),
            "far_signals": pd.array(far, dtype="Int64"),
        }
    )


def likeness(parts: pd.DataFrame, signals: list[str] = SIGNALS) -> pd.DataFrame:
    """How much each part resembles the one before, by rank, with and without the slow trend."""
    order = np.arange(len(parts))
    rows = []
    for signal in signals:
        values = parts[signal].to_numpy(dtype=float)
        present = ~np.isnan(values)
        if present.sum() < 50 or np.ptp(values[present]) == 0:
            continue
        ranks = stats.rankdata(values[present])
        trend = np.polyval(np.polyfit(order[present], ranks, 3), order[present])
        rows.append((signal, _lag_one(ranks), _lag_one(ranks - trend)))
    return pd.DataFrame(rows, columns=["signal", "likeness", "likeness_without_trend"])


def _lag_one(values: np.ndarray) -> float:
    centred = values - values.mean()
    total = float((centred**2).sum())
    return float((centred[1:] * centred[:-1]).sum() / total) if total > 0 else 0.0
