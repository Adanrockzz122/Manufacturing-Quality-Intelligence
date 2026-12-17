"""Simulate what an inspection policy might be worth, from assumptions the user supplies.

SECOM contains no cost information. There are deliberately no default costs.
"""

import math
from dataclasses import asdict, dataclass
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
