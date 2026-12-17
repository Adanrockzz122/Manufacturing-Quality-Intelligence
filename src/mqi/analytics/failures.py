"""The failure rate part by part: when it changed, and how soon that could have been known."""

from typing import Any

import numpy as np
import pandas as pd

from mqi.analytics.onsets import describe, find_changes
from mqi.analytics.signals import wilson_interval
from mqi.data.columns import FAILED, PART_ID, TESTED_AT

WINDOW = 100
REFERENCE = 196
RATIO = 2.0
# Parts between false alarms, on average, if the rate never changes.
QUIET = 1000


def rolling_rate(failed: np.ndarray, window: int = WINDOW) -> list[tuple[float, float, float]]:
    """The rate among the latest parts, with its interval, at each part."""
    total = np.concatenate([[0], np.cumsum(failed)])
    result = []
    for end in range(window, len(failed) + 1):
        failures = int(total[end] - total[end - window])
        low, high = wilson_interval(failures, window)
        result.append((failures / window, low, high))
    return result


def cusum(failed: np.ndarray, usual: float, changed: float) -> np.ndarray:
    """Evidence that the rate is now `changed` and not `usual`, starting again at zero."""
    up = np.log(changed / usual)
    down = np.log((1 - changed) / (1 - usual))
    score, path = 0.0, np.empty(len(failed))
    for i, bad in enumerate(failed):
        score = max(0.0, score + (up if bad else down))
        path[i] = score
    return path


def alarm_limit(usual: float, changed: float, seed: int, quiet: int = QUIET) -> float:
    """The limit that a steady rate crosses about once in `quiet` parts."""
    rng = np.random.default_rng(seed)
    # A half-life of `quiet` means that half of the runs cross before then.
    highest = [cusum(rng.random(quiet) < usual, usual, changed).max() for _ in range(400)]
    return float(np.quantile(highest, np.exp(-1)))


def watch(failed: np.ndarray, reference: int, seed: int) -> tuple[list[dict[str, Any]], float]:
    """Alarms as they would have rung, looking only backwards, and the rate first learned.

    The usual rate is learned from the first parts. After each alarm it is learned again, so
    that a lasting change rings once and not for ever.
    """
    alarms: list[dict[str, Any]] = []
    first = 0.0
    start = 0
    while start + reference < len(failed):
        learned = failed[start : start + reference]
        usual = float((learned.sum() + 0.5) / (len(learned) + 1))
        first = first or usual
        watched = failed[start + reference :]
        rung = []
        for direction, changed in (("up", min(0.9, usual * RATIO)), ("down", usual / RATIO)):
            over = np.flatnonzero(
                cusum(watched, usual, changed) > alarm_limit(usual, changed, seed)
            )
            if len(over):
                rung.append((int(over[0]), direction))
        if not rung:
            break
        at, direction = min(rung)
        position = start + reference + at
        alarms.append({"direction": direction, "position": position, "usual": usual})
        start = position + 1
    return alarms, first


def failure_monitor(parts: pd.DataFrame, seed: int) -> dict[str, Any]:
    """Dated changes found with hindsight, and alarms that look only backwards."""
    failed = parts[FAILED].to_numpy()
    numbers = parts[PART_ID].to_numpy()
    times = parts[TESTED_AT]
    reference = min(REFERENCE, len(failed) // 8)
    changes = []
    found = find_changes(failed.astype(float), seed, 1000)
    edges = [0, *(c.position for c in found), len(failed)]
    for number, change in enumerate(found, start=1):
        before = failed[edges[number - 1] : change.position]
        after = failed[change.position : edges[number + 1]]
        changes.append(
            describe(change, parts)
            | {
                "before": float(before.mean()),
                "after": float(after.mean()),
                "before_interval": list(wilson_interval(int(before.sum()), len(before))),
                "after_interval": list(wilson_interval(int(after.sum()), len(after))),
            }
        )
    rung, usual = watch(failed, reference, seed)
    alarms = [
        {
            "direction": alarm["direction"],
            "usual": alarm["usual"],
            "part": int(numbers[alarm["position"]]),
            "date": times.iloc[alarm["position"]].isoformat(),
        }
        for alarm in rung
    ]
    rates = rolling_rate(failed)
    step = max(1, len(rates) // 400)
    return {
        "window": WINDOW,
        "rates": [
            {
                "part": int(numbers[i + WINDOW - 1]),
                "date": times.iloc[i + WINDOW - 1].isoformat(),
                "rate": rates[i][0],
                "low": rates[i][1],
                "high": rates[i][2],
            }
            for i in range(0, len(rates), step)
        ],
        "changes": changes,
        "reference_parts": reference,
        "reference_rate": usual,
        "quiet": QUIET,
        "ratio": RATIO,
        "alarms": alarms,
    }
