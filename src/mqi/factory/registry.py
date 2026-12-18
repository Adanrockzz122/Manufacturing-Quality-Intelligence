"""Sealed forecasts: each is hashed with the one before it, so that none can be changed or
slipped in later without breaking the chain. The order is proven only if someone else also
holds the hashes.

Evidence is an e-value: the product, over settled forecasts, of how much more likely each
outcome was under the forecast than under the baseline. It can be read at any time, and the
chance that it ever reaches 20 when the forecasts are no better than the baseline is at most 5%.
"""

import hashlib
import json
from typing import Any

ACT = 20.0


def seal(previous: str, forecast: dict[str, Any]) -> str:
    """The hash of a forecast and of the chain before it."""
    text = json.dumps(
        {"previous": previous, **forecast}, sort_keys=True, separators=(",", ":"), default=str
    )
    return hashlib.sha256(text.encode()).hexdigest()


def intact(chain: list[dict[str, Any]]) -> int | None:
    """The position of the first forecast whose seal does not match, or None if all do."""
    previous = ""
    for i, row in enumerate(chain):
        if row["previous"] != previous or seal(previous, row["sealed"]) != row["hash"]:
            return i
        previous = row["hash"]
    return None


def evidence(settled: list[tuple[float, float, bool]]) -> list[float]:
    """The e-value after each settled forecast: (forecast, baseline, happened)."""
    value, path = 1.0, []
    for forecast, baseline, happened in settled:
        value *= (forecast if happened else 1 - forecast) / (baseline if happened else 1 - baseline)
        path.append(value)
    return path


def verdict(value: float) -> str:
    if value >= ACT:
        return "Enough evidence that these forecasts beat the baseline."
    if value <= 1 / ACT:
        return "The baseline has done much better than these forecasts."
    return "Evidence so far: not enough to act."
