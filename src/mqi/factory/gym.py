"""The quality gym: find what went wrong in a simulated process, with a budget of tests.

Scoring rewards being right and being honest about how sure one was, not only the answer:
the confidence given is scored with the Brier rule, which no guessing strategy can beat.
"""

from typing import Any

import numpy as np
import pandas as pd

from mqi.factory.process import KINDS, SIGNALS, Fault, affected, run

BUDGET = 20
PARTS = 1500
BEFORE, AFTER = 300, 100


def new_round(seed: int) -> tuple[pd.DataFrame, dict[str, Any]]:
    """A process with one hidden fault, somewhere in the second half of the record."""
    rng = np.random.default_rng(seed)
    fault = Fault(kind=KINDS[int(rng.integers(len(KINDS)))], start=int(rng.integers(600, 1250)))
    return run(seed, PARTS, (fault,))


def compare(parts: pd.DataFrame, signal: str, at: int, seed: int) -> dict[str, Any]:
    """How far a signal moved after a part, against the parts before, with a 95% interval."""
    if signal not in SIGNALS:
        raise ValueError(f"There is no signal {signal}.")
    if not BEFORE <= at <= len(parts) - AFTER:
        raise ValueError(f"Choose a part between {BEFORE} and {len(parts) - AFTER}.")
    values = parts[signal].to_numpy(dtype=float)
    before = values[at - BEFORE : at]
    after = values[at : at + AFTER]
    before, after = before[np.isfinite(before)], after[np.isfinite(after)]
    spread = float(np.std(before, ddof=1))
    rng = np.random.default_rng(seed)
    # Resampled in runs of 25 parts, because neighbouring parts are alike.
    runs_before = [before[i : i + 25] for i in range(0, len(before), 25)]
    runs_after = [after[i : i + 25] for i in range(0, len(after), 25)]
    draws = [
        np.mean(
            np.concatenate(
                [runs_after[j] for j in rng.integers(0, len(runs_after), len(runs_after))]
            )
        )
        - np.mean(
            np.concatenate(
                [runs_before[j] for j in rng.integers(0, len(runs_before), len(runs_before))]
            )
        )
        for _ in range(400)
    ]
    low, high = np.quantile(draws, [0.025, 0.975]) / spread
    return {
        "test": "compare",
        "signal": signal,
        "at": at,
        "shift": float((after.mean() - before.mean()) / spread),
        "low": float(low),
        "high": float(high),
    }


def failure_rate(parts: pd.DataFrame, start: int, end: int) -> dict[str, Any]:
    """The share of parts that failed, with a Wilson 95% interval."""
    if not 0 <= start < end <= len(parts) or end - start < 20:
        raise ValueError("Choose at least 20 parts inside the record.")
    failed = (parts["result"].iloc[start:end] == "fail").to_numpy()
    n, k, z = len(failed), int(failed.sum()), 1.96
    centre = (k + z * z / 2) / (n + z * z)
    half = z * np.sqrt(k * (n - k) / n + z * z / 4) / (n + z * z)
    return {
        "test": "failure_rate",
        "start": start,
        "end": end,
        "rate": k / n,
        "low": float(centre - half),
        "high": float(centre + half),
    }


def score(
    truth: dict[str, Any], answer: dict[str, Any], tests: list[dict[str, Any]]
) -> dict[str, Any]:
    """Compare an answer with the truth."""
    [fault] = truth["faults"]
    right_kind = answer["kind"] == fault["kind"]
    named, moved = set(answer["signals"]), set(affected(Fault(fault["kind"], fault["start"])))
    confidence = float(answer["confidence"])
    off_by = abs(int(answer["start"]) - fault["start"])
    asked = [t["signal"] for t in tests if t["test"] == "compare"]
    return {
        "right_kind": right_kind,
        "start_off_by": off_by,
        "signals_found": sorted(named & moved),
        "signals_missed": sorted(moved - named),
        # Named as moved when they had not: a false conclusion.
        "false_conclusions": sorted(named - moved),
        "tests_spent": len(tests),
        "tests_on_unmoved_signals": sum(s not in moved for s in asked),
        "brier": (confidence - right_kind) ** 2,
        "points": round(
            100 * (1 - (confidence - right_kind) ** 2)
            - 10 * len(named - moved)
            - (20 if off_by > 100 else 0)
            + (BUDGET - len(tests)),
        ),
    }
