"""Methods that judge whether a signal has moved, including ones added by others.

A plug-in is a Python package with an entry point in the group "mqi.detectors". It names a
function that takes the earlier readings and the new ones, and returns a number that is larger
the more they differ. Before anyone relies on it, it takes the same examination as the built-in
methods: planted faults at an equal false alarm rate (examples/detector-plugin shows one).
"""

from collections.abc import Callable
from importlib.metadata import entry_points
from typing import Any

import numpy as np

from mqi.analytics import faults

GROUP = "mqi.detectors"
Detector = Callable[[np.ndarray, np.ndarray], float]


def installed() -> dict[str, tuple[Detector, str]]:
    """Every method that can be used, built in first. A plug-in that fails to load is skipped."""
    found: dict[str, tuple[Detector, str]] = {
        name: (method, "built in") for name, method in faults.DETECTORS.items()
    }
    for point in entry_points(group=GROUP):
        if point.name in found:
            continue
        try:
            method = point.load()
        except Exception:
            continue
        if callable(method):
            found[point.name] = (method, point.value.split(":")[0])
    return found


def examine(
    method: Detector, signals: dict[str, np.ndarray], seed: int, trials: int = 100
) -> dict[str, Any]:
    """The examination: false alarms, and planted faults found, beside the method in use."""
    chosen = {"Stability index": faults.DETECTORS["Stability index"], "Examined": method}
    saved = faults.DETECTORS
    faults.DETECTORS = chosen
    try:
        return faults.league(signals, seed, trials=trials, calm=trials * 3)
    finally:
        faults.DETECTORS = saved
