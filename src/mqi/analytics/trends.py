"""Describe each signal and the failure rate through time."""

import numpy as np
import pandas as pd

from mqi.analytics.signals import compare_outcomes, drift, failure_rates
from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.data.periods import time_blocks

QUANTILES = {"low": 0.1, "median": 0.5, "high": 0.9}


def weekly_failures(parts: pd.DataFrame) -> pd.DataFrame:
    """Failure rate with its interval for each calendar week that has parts."""
    week = parts[TESTED_AT].dt.to_period("W").dt.start_time
    return failure_rates(parts, week).rename_axis("week").reset_index()


def signal_summary(parts: pd.DataFrame, signals: list[str] = SIGNALS) -> pd.DataFrame:
    """One row per signal: how it varies, and how it relates to failure and to time.

    The effect is the AUC of the signal alone, comparing parts only within time periods.
    """
    values = parts[signals]
    summary = pd.DataFrame(
        {"missing": values.isna().mean(), "distinct": values.nunique()}
    ).rename_axis("signal")
    # Where passed parts usually lie. The spread is a standard deviation estimated from the
    # middle half of values, so that a few extreme ones do not inflate it.
    passed = values[~parts[FAILED]]
    middle = passed.quantile(0.75) - passed.quantile(0.25)
    within = compare_outcomes(parts, time_blocks(len(parts)), signals)
    trend = drift(parts, signals)
    return summary.assign(
        passed_median=passed.median(),
        passed_spread=middle / 1.349,
        effect=within["effect"],
        effect_q=within["q"],
        time_correlation=trend["correlation"],
        time_q=trend["q"],
    ).reset_index()


def signal_by_period(parts: pd.DataFrame, signals: list[str] = SIGNALS) -> pd.DataFrame:
    """Spread and missing share of every signal in each period, in long form."""
    periods = time_blocks(len(parts))
    frames = []
    for period in np.unique(periods):
        chosen = parts.loc[periods == period, signals]
        frame = pd.DataFrame(
            {name: chosen.quantile(q) for name, q in QUANTILES.items()}
            | {"missing": chosen.isna().mean()}
        ).rename_axis("signal")
        frames.append(frame.assign(period=int(period)).reset_index())
    return pd.concat(frames, ignore_index=True)


def period_table(parts: pd.DataFrame) -> pd.DataFrame:
    """When each period starts and ends, with its failure rate."""
    periods = pd.Series(time_blocks(len(parts)), index=parts.index, name="period")
    times = parts[TESTED_AT].groupby(periods)
    rates = failure_rates(parts[[FAILED]], periods)
    return rates.assign(start=times.min(), end=times.max()).reset_index()
