"""Several lines at once: what each shows, what they share, and summaries safe to pass on."""

from typing import Any

import numpy as np
from scipy import optimize, special

# Dates this close can be the same event on two lines.
SAME_DAYS = 3


def shrunken_rates(failures: np.ndarray, parts: np.ndarray) -> dict[str, Any]:
    """Failure rates that borrow strength from each other, with 95% intervals.

    A line with few parts is pulled towards the others, and one with many keeps its own rate.
    """
    rate = failures.sum() / parts.sum()

    def misfit(log_size: np.ndarray) -> float:
        a, b = rate * np.exp(log_size[0]), (1 - rate) * np.exp(log_size[0])
        fit = special.betaln(failures + a, parts - failures + b) - special.betaln(a, b)
        return float(-fit.sum())

    size = float(
        np.exp(
            optimize.minimize_scalar(
                lambda s: misfit(np.array([s])), bounds=(0, 12), method="bounded"
            ).x
        )
    )
    a, b = failures + rate * size, parts - failures + (1 - rate) * size
    return {
        "overall": float(rate),
        "rates": (a / (a + b)).tolist(),
        "low": special.betaincinv(a, b, 0.025).tolist(),
        "high": special.betaincinv(a, b, 0.975).tolist(),
        "own_weight": (parts / (parts + size)).tolist(),
    }


def shared_events(lines: dict[str, list[dict[str, Any]]]) -> list[dict[str, Any]]:
    """Events of different lines within a few days of each other, as one entry."""
    every = sorted(
        (np.datetime64(event["date"]), name, event)
        for name, events in lines.items()
        for event in events
    ) if lines else []  # fmt: skip
    groups: list[list[tuple[np.datetime64, str, dict[str, Any]]]] = []
    for item in every:
        if groups and (item[0] - groups[-1][-1][0]) <= np.timedelta64(SAME_DAYS, "D"):
            groups[-1].append(item)
        else:
            groups.append([item])
    return [
        {
            "date": str(group[0][0]),
            "lines": sorted({name for _, name, _ in group}),
            "shared": len({name for _, name, _ in group}) > 1,
        }
        for group in groups
    ]


def private_summary(
    failures: int, parts: int, budget: float, rng: np.random.Generator
) -> dict[str, float]:
    """Counts with Laplace noise, so that no single part can be read out of them.

    Adding or removing one part changes each count by at most one. Each takes half the budget.
    """
    if budget <= 0:
        raise ValueError("the privacy budget must be positive")
    scale = 2 / budget
    noisy_parts = max(1.0, parts + rng.laplace(scale=scale))
    noisy_failures = min(noisy_parts, max(0.0, failures + rng.laplace(scale=scale)))
    return {
        "parts": noisy_parts,
        "failures": noisy_failures,
        "rate": noisy_failures / noisy_parts,
        # Two counts, each within this distance with 95% probability.
        "noise": float(scale * np.log(1 / 0.05)),
    }
