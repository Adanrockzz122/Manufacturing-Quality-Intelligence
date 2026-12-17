"""What a process does against what is allowed. Refused while the process is not steady."""

from typing import Any

import numpy as np
from scipy import stats

from mqi.analytics.onsets import find_changes
from mqi.analytics.spc import control_chart

MIN_VALUES = 50


def capability(
    values: np.ndarray, lower: float | None, upper: float | None, seed: int = 0
) -> dict[str, Any]:
    """Capability with its interval, or the reasons why a figure would mean nothing.

    Quantiles take the place of three standard deviations, so a skewed signal is judged by its
    own shape. For a bell shape both give the same.
    """
    values = values[np.isfinite(values)]
    if lower is None and upper is None:
        raise ValueError("at least one limit is needed, and it must come from you")
    if lower is not None and upper is not None and lower >= upper:
        raise ValueError("the lower limit must lie below the upper one")
    if len(values) < MIN_VALUES:
        raise ValueError(f"at least {MIN_VALUES} readings are needed, in the order they were made")
    if np.ptp(values) == 0:
        raise ValueError("the readings never change")
    reasons = []
    changes = find_changes(values, seed)
    if changes:
        reasons.append(
            f"The level changed {'once' if len(changes) == 1 else f'{len(changes)} times'}, first "
            f"at reading {changes[0].position + 1}."
        )
    chart = control_chart(values, np.ones(len(values), dtype=bool), "individuals", quiet=370)
    beyond = sum(rule == "limit" for _, rule in chart.alarms)
    if beyond > max(2, 0.01 * len(values)):
        reasons.append(f"{beyond} readings lie beyond limits fitted to the readings themselves.")
    rng = np.random.default_rng(seed)
    runs = np.array_split(np.arange(len(values)), max(2, len(values) // 14))
    draws = []
    for _ in range(1000):
        chosen = np.concatenate([runs[i] for i in rng.integers(0, len(runs), len(runs))])
        draws.append(_index(values[chosen], lower, upper))
    outside = np.zeros(len(values), dtype=bool)
    if lower is not None:
        outside |= values < lower
    if upper is not None:
        outside |= values > upper
    low, high = np.quantile(draws, [0.025, 0.975])
    return {
        "readings": len(values),
        "steady": not reasons,
        "reasons": reasons,
        "index": None if reasons else _index(values, lower, upper),
        "low": None if reasons else float(low),
        "high": None if reasons else float(high),
        "outside": int(outside.sum()),
        "middle": float(np.median(values)),
        "bell_shaped": bool(stats.shapiro(values[:5000]).pvalue > 0.01),
    }


def _index(values: np.ndarray, lower: float | None, upper: float | None) -> float:
    """Distance to the nearer limit, as a multiple of the reach of the process on that side."""
    low, middle, high = _reach(values)
    sides = []
    if lower is not None:
        sides.append((middle - lower) / max(middle - low, 1e-300))
    if upper is not None:
        sides.append((upper - middle) / max(high - middle, 1e-300))
    return float(min(sides))


def _reach(values: np.ndarray) -> tuple[float, float, float]:
    """Where 99.73% of readings lie. The tails are drawn out from the 5% and 95% points, because
    a few hundred readings say nothing about the last one in a thousand."""
    low, middle, high = np.quantile(values, [0.05, 0.5, 0.95])
    stretch = 3 / stats.norm.ppf(0.95)
    return (
        float(middle - stretch * (middle - low)),
        float(middle),
        float(middle + stretch * (high - middle)),
    )
