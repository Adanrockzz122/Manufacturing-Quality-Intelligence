"""Plant known changes in real signals, to measure which methods find them and how soon.

The background is made from a signal's own runs of neighbouring parts in a random order, so it
varies and repeats itself like the real one but holds no lasting change of its own.
"""

from collections.abc import Callable
from typing import Any, Literal

import numpy as np
from scipy import stats

from mqi.analytics.monitoring import stability_index
from mqi.analytics.onsets import best_cut
from mqi.analytics.signals import wilson_interval

Fault = Literal["step", "slope", "noise", "stuck"]
FAULTS: dict[str, str] = {
    "step": "The level moves at once, by the given number of spreads",
    "slope": "The level moves steadily, and arrives there at the last part",
    "noise": "The spread grows by the given factor, around the same level",
    "stuck": "The given share of parts repeats one value, like a sensor that hangs",
}
SIZES: dict[str, tuple[float, ...]] = {
    "step": (0.25, 0.5, 1.0, 2.0),
    "slope": (0.5, 1.0, 2.0, 4.0),
    "noise": (1.25, 1.5, 2.0, 3.0),
    "stuck": (0.1, 0.25, 0.5, 1.0),
}
WINDOWS = (14, 28, 56, 112)
REFERENCE = 392
RUN = 14
RATE = 0.05


def background(values: np.ndarray, length: int, rng: np.random.Generator) -> np.ndarray:
    present = values[~np.isnan(values)]
    starts = rng.integers(0, max(1, len(present) - RUN + 1), int(np.ceil(length / RUN)))
    return np.concatenate([present[s : s + RUN] for s in starts])[:length]


def plant(
    now: np.ndarray, fault: Fault, size: float, spread: float, rng: np.random.Generator
) -> np.ndarray:
    middle = float(np.median(now))
    if fault == "step":
        changed = now + size * spread
    elif fault == "slope":
        changed = now + size * spread * np.linspace(0, 1, len(now))
    elif fault == "noise":
        changed = middle + size * (now - middle)
    else:
        changed = np.where(rng.random(len(now)) < size, now[0], now)
    return np.asarray(changed, dtype=float)


def _rank_shift(before: np.ndarray, now: np.ndarray) -> float:
    ranks = stats.rankdata(np.concatenate([before, now]))
    n, m = len(before), len(now)
    u = ranks[n:].sum() - m * (m + 1) / 2
    return float(abs(u - n * m / 2) / np.sqrt(n * m * (n + m + 1) / 12))


def _weighted(before: np.ndarray, now: np.ndarray) -> float:
    z = (now - before.mean()) / (before.std() or 1)
    level, highest = 0.0, 0.0
    for value in z:
        level += 0.2 * (value - level)
        highest = max(highest, abs(level))
    return highest


def _spread_ratio(before: np.ndarray, now: np.ndarray) -> float:
    middle = np.median(before)
    return _rank_shift(np.abs(before - middle), np.abs(now - middle))


# Larger means more different. Every method sees the same parts, and nothing else.
DETECTORS: dict[str, Callable[[np.ndarray, np.ndarray], float]] = {
    "Stability index": lambda before, now: stability_index(before, now)[0],
    "Kolmogorov-Smirnov": lambda before, now: float(stats.ks_2samp(before, now).statistic),
    "Energy distance": lambda before, now: float(
        stats.energy_distance(before, now) / (before.std() or 1)
    ),
    "Rank shift": _rank_shift,
    "EWMA": _weighted,
    "Change of spread": _spread_ratio,
}


def league(
    signals: dict[str, np.ndarray], seed: int, trials: int = 300, calm: int = 1000
) -> dict[str, Any]:
    """Every method at the same false alarm rate, for each fault, size and number of parts."""
    rng = np.random.default_rng(seed)
    names = list(signals)

    def draw(window: int) -> tuple[np.ndarray, np.ndarray, float]:
        values = signals[names[rng.integers(len(names))]]
        series = background(values, REFERENCE + window, rng)
        low, high = np.quantile(series[:REFERENCE], [0.25, 0.75])
        return series[:REFERENCE], series[REFERENCE:], float((high - low) / 1.349)

    limits: dict[int, dict[str, float]] = {}
    false: dict[str, list[int]] = {name: [0, 0] for name in DETECTORS}
    for window in WINDOWS:
        scores = {name: np.empty(2 * calm) for name in DETECTORS}
        for i in range(2 * calm):
            before, now, _ = draw(window)
            for name, score in DETECTORS.items():
                scores[name][i] = score(before, now)
        # One half sets the limit, and the other half checks it.
        limits[window] = {n: float(np.quantile(s[:calm], 1 - RATE)) for n, s in scores.items()}
        for name, s in scores.items():
            false[name][0] += int((s[calm:] > limits[window][name]).sum())
            false[name][1] += calm
    rows = []
    for fault, sizes in SIZES.items():
        for size in sizes:
            for window in WINDOWS:
                found = dict.fromkeys(DETECTORS, 0)
                for _ in range(trials):
                    before, now, spread = draw(window)
                    changed = plant(now, fault, size, spread, rng)  # type: ignore[arg-type]
                    for name, score in DETECTORS.items():
                        found[name] += score(before, changed) > limits[window][name]
                for name, count in found.items():
                    low, high = wilson_interval(int(count), trials)
                    rows.append(
                        {
                            "detector": name, "fault": fault, "size": size, "parts": window,
                            "found": count / trials, "low": low, "high": high,
                        }
                    )  # fmt: skip
    return {
        "trials": trials,
        "rate": RATE,
        "reference": REFERENCE,
        "signals": len(names),
        "faults": FAULTS,
        "false_alarms": [
            {
                "detector": name,
                "rate": hits / total,
                "low": wilson_interval(hits, total)[0],
                "high": wilson_interval(hits, total)[1],
            }
            for name, (hits, total) in false.items()
        ],
        "results": rows,
    }


def try_fault(
    values: np.ndarray, fault: Fault, size: float, at: int, length: int, seed: int
) -> dict[str, Any]:
    """One planted fault, to look at: the series, and where the strongest change is found."""
    rng = np.random.default_rng(seed)
    series = background(values, length, rng)
    low, high = np.quantile(series[:at], [0.25, 0.75])
    spread = float((high - low) / 1.349)
    planted = np.concatenate([series[:at], plant(series[at:], fault, size, spread, rng)])
    place, strength = best_cut(stats.rankdata(planted))
    runs = np.arange(length) // RUN
    highest = []
    for _ in range(199):
        order = np.argsort(rng.random(runs.max() + 1)[runs], kind="stable")
        highest.append(best_cut(stats.rankdata(planted[order]))[1])
    p = (1 + sum(h >= strength for h in highest)) / 200
    return {
        "values": planted.tolist(),
        "planted_at": at,
        "found_at": place if p <= 0.05 else None,
        "strongest_at": place,
        "p": p,
    }
