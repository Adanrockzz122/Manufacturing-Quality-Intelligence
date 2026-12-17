"""Simulate what an inspection policy might be worth, from assumptions the user supplies.

SECOM contains no cost information. There are deliberately no default costs.
"""

import math
from dataclasses import asdict, dataclass, replace
from typing import Any


@dataclass(frozen=True)
class Assumptions:
    """Amounts share one currency, chosen by the user. All of them are invented inputs."""

    parts: int
    failure_rate: float
    inspected_share: float
    inspection_cost: float
    found_failure_cost: float
    escaped_failure_cost: float
    # Perfect inspection unless the user says otherwise, which is what the product first assumed.
    caught_share: float = 1.0
    false_alarm_share: float = 0.0
    false_alarm_cost: float = 0.0

    def __post_init__(self) -> None:
        for name, value in asdict(self).items():
            if not math.isfinite(value) or value < 0:
                raise ValueError(f"{name} must be zero or more, got {value}")
        for name in ("failure_rate", "inspected_share", "caught_share", "false_alarm_share"):
            if getattr(self, name) > 1:
                raise ValueError(f"{name} must be between 0 and 1, got {getattr(self, name)}")


def simulate(
    assumptions: Assumptions, recall: float, recall_low: float, recall_high: float
) -> dict[str, Any]:
    """Compare a risk-based policy with no inspection and with random inspection.

    Recall is the share of failures among the inspected parts. Its interval carries through
    to the result. Inspection catches the stated share of the failures it looks at, and raises
    a false alarm on the stated share of good parts. Both apply to random inspection as well.
    """
    if not 0 <= recall_low <= recall <= recall_high <= 1:
        raise ValueError("recall must lie inside its own interval, between 0 and 1")
    failures = assumptions.parts * assumptions.failure_rate
    gain = assumptions.escaped_failure_cost - assumptions.found_failure_cost
    inspected = assumptions.parts * assumptions.inspected_share
    alarm = assumptions.false_alarm_share * assumptions.false_alarm_cost
    # Every failure among the inspected parts is one good part fewer to raise a false alarm on.
    fixed = inspected * (assumptions.inspection_cost + alarm)
    worth = failures * (assumptions.caught_share * gain + alarm)

    def saving(share_found: float) -> float:
        return share_found * worth - fixed

    bounds = sorted((saving(recall_low), saving(recall_high)))
    return {
        "simulated": True,
        "assumptions": asdict(assumptions),
        "recall": {"value": recall, "low": recall_low, "high": recall_high},
        "saving": {"value": saving(recall), "low": bounds[0], "high": bounds[1]},
        "saving_with_random_inspection": saving(assumptions.inspected_share),
        "break_even_recall": _break_even(fixed, worth),
    }


def _break_even(cost: float, gain_if_all_found: float) -> float | None:
    """Share of failures that must be found to cover the cost. None if it cannot be covered."""
    if cost == 0:
        return 0.0
    needed = cost / gain_if_all_found if gain_if_all_found > 0 else math.inf
    return needed if needed <= 1 else None


# How far each assumption is moved to see what it decides: to a quarter and to four times its
# value, kept inside what it can be. Guesses about costs are often out by that much.
FACTOR = 4.0
GRID = 9
SHARES = frozenset({"failure_rate", "inspected_share", "caught_share", "false_alarm_share"})


def _moved(assumptions: Assumptions, name: str, factor: float) -> Assumptions:
    value = getattr(assumptions, name) * factor
    if name in SHARES:
        value = min(value, 1.0)
    if name == "parts":
        value = max(1, round(value))
    return replace(assumptions, **{name: value})


def explore(
    assumptions: Assumptions, recall: float, recall_low: float, recall_high: float
) -> dict[str, Any]:
    """Which assumption decides whether following the model pays, and where each policy wins.

    The recall of the model is treated as one more uncertain input, moved across its interval.
    Random inspection keeps the same share; its recall is that share by definition.
    """
    base = simulate(assumptions, recall, recall_low, recall_high)["saving"]["value"]

    def saving(a: Assumptions, found: float = recall) -> float:
        return float(
            simulate(a, found, min(found, recall_low), max(found, recall_high))["saving"]["value"]
        )

    swings: list[dict[str, Any]] = [
        {
            "assumption": "recall",
            "low": saving(assumptions, recall_low),
            "high": saving(assumptions, recall_high),
        }
    ]
    for name in asdict(assumptions):
        if getattr(assumptions, name) == 0:
            continue  # A zero stays zero when scaled; the user has said it does not apply.
        if name == "inspected_share":
            continue  # The model's recall was measured at this share, so it cannot be moved alone.
        a, b = (
            saving(_moved(assumptions, name, 1 / FACTOR)),
            saving(_moved(assumptions, name, FACTOR)),
        )
        swings.append({"assumption": name, "low": min(a, b), "high": max(a, b)})
    for swing in swings:
        swing["changes_sign"] = swing["low"] < 0 < swing["high"]
    swings.sort(key=lambda s: s["high"] - s["low"], reverse=True)

    steps = [FACTOR ** (2 * i / (GRID - 1) - 1) for i in range(GRID)]
    cells = []
    for i, x in enumerate(steps):
        for j, y in enumerate(steps):
            costs = replace(
                assumptions,
                inspection_cost=assumptions.inspection_cost * x,
                escaped_failure_cost=assumptions.escaped_failure_cost * y,
            )
            result = simulate(costs, recall, recall_low, recall_high)
            model, random = result["saving"], result["saving_with_random_inspection"]
            # Following the model wins only if it beats the others even at the low end of its range.
            if model["low"] > max(0.0, random):
                winner = "model"
            elif model["high"] < max(0.0, random):
                winner = "random" if random > 0 else "none"
            else:
                winner = "unclear"
            cells.append({"x": i, "y": j, "winner": winner, "saving": model["value"]})
    return {
        "simulated": True,
        "saving": base,
        "factor": FACTOR,
        "swings": swings,
        "steps": steps,
        "cells": cells,
    }
