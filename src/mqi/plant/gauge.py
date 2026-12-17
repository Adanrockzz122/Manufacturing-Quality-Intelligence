"""How much of a signal's spread comes from measuring it: a crossed gauge study.

Every operator measures every part the same number of times. Intervals come from resampling
parts, which are what differ from one study to the next.
"""

from typing import Any

import numpy as np

POOL_ABOVE = 0.25
RESAMPLES = 1000


def anova(readings: np.ndarray) -> dict[str, float]:
    """Mean squares and variance components. Axes are parts, operators and repeats."""
    from scipy import stats

    parts, operators, repeats = readings.shape
    grand = readings.mean()
    by_part, by_operator = readings.mean(axis=(1, 2)), readings.mean(axis=(0, 2))
    cells = readings.mean(axis=2)
    ss_part = operators * repeats * ((by_part - grand) ** 2).sum()
    ss_operator = parts * repeats * ((by_operator - grand) ** 2).sum()
    ss_cells = repeats * ((cells - grand) ** 2).sum()
    ss_both = ss_cells - ss_part - ss_operator
    ss_error = ((readings - cells[..., None]) ** 2).sum()
    df = {
        "part": parts - 1,
        "operator": operators - 1,
        "both": (parts - 1) * (operators - 1),
        "error": parts * operators * (repeats - 1),
    }
    ms_part, ms_operator = ss_part / df["part"], ss_operator / df["operator"]
    ms_both, ms_error = ss_both / df["both"], ss_error / df["error"]
    ratio = ms_both / ms_error if ms_error > 0 else np.inf
    p_both = float(stats.f.sf(ratio, df["both"], df["error"]))
    if p_both > POOL_ABOVE:
        # Operators measure all parts alike, so the interaction is only more noise.
        noise = (ss_both + ss_error) / (df["both"] + df["error"])
        base, interaction = noise, 0.0
    else:
        noise, base = ms_error, ms_both
        interaction = max(0.0, (ms_both - ms_error) / repeats)
    return {
        "ms_part": float(ms_part),
        "ms_operator": float(ms_operator),
        "ms_interaction": float(ms_both),
        "ms_error": float(ms_error),
        "p_interaction": p_both,
        "repeatability": float(noise),
        "operator": float(max(0.0, (ms_operator - base) / (parts * repeats))),
        "interaction": float(interaction),
        "part": float(max(0.0, (ms_part - base) / (operators * repeats))),
    }


def study(readings: np.ndarray, seed: int = 0) -> dict[str, Any]:
    """Shares of the spread, with 95% intervals, and how many groups the gauge can tell apart."""
    if readings.ndim != 3 or readings.shape[0] < 5 or min(readings.shape[1:]) < 2:
        raise ValueError("a study needs at least 5 parts, 2 operators and 2 repeats")
    if not np.isfinite(readings).all():
        raise ValueError("every operator must measure every part the same number of times")
    if np.ptp(readings) == 0:
        raise ValueError("every reading is the same")
    found = anova(readings)
    shares = _shares(found)
    rng = np.random.default_rng(seed)
    n = len(readings)
    draws = [
        _shares(anova(readings[rng.integers(0, n, n)])) for _ in range(RESAMPLES)
    ]  # fmt: skip
    return {
        **found,
        "shares": [
            {
                "source": name,
                "share": value,
                "low": float(np.quantile([d[name] for d in draws], 0.025)),
                "high": float(np.quantile([d[name] for d in draws], 0.975)),
            }
            for name, value in shares.items()
        ],
        "groups": max(1, int(1.41 * np.sqrt(found["part"] / max(_gauge(found), 1e-300)))),
    }


def _gauge(found: dict[str, float]) -> float:
    return found["repeatability"] + found["operator"] + found["interaction"]


def _shares(found: dict[str, float]) -> dict[str, float]:
    """Shares of the standard deviation, which do not add up to one."""
    total = _gauge(found) + found["part"]
    if total <= 0:
        return dict.fromkeys(("gauge", "equipment", "operators", "parts"), 0.0)
    return {
        "gauge": float(np.sqrt(_gauge(found) / total)),
        "equipment": float(np.sqrt(found["repeatability"] / total)),
        "operators": float(np.sqrt((found["operator"] + found["interaction"]) / total)),
        "parts": float(np.sqrt(found["part"] / total)),
    }
