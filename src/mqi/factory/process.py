"""A simulated process whose true causes are known. Synthetic: it resembles no real plant.

Five hidden conditions drive thirty signals, six each, through noise. Failures depend on two of
the conditions. A fault changes a condition, or only the way some signals are measured, from a
given part on. The truth is returned separately, so that a screen can hide it until asked.
"""

from dataclasses import asdict, dataclass
from typing import Any, Literal

import numpy as np
import pandas as pd

Kind = Literal["heater", "wear", "sensor", "batch"]
KINDS: tuple[Kind, ...] = ("heater", "wear", "sensor", "batch")
CONDITIONS = ("heat", "wear", "material", "speed", "humidity")
PER_CONDITION = 6
SIGNALS = [f"V{i + 1:02d}" for i in range(len(CONDITIONS) * PER_CONDITION)]
MAINTENANCE_EVERY = 400
BATCH_SIZE = 150

DESCRIPTION: dict[Kind, str] = {
    "heater": "The heat rose in one step, and parts failed more often.",
    "wear": "Wear began to build faster, and failures rose with it.",
    "sensor": "Some signals were measured differently. Nothing real changed, and failures did not.",
    "batch": "A batch of material was unlike the others, and its parts failed more often.",
}


@dataclass(frozen=True)
class Fault:
    kind: Kind
    start: int
    size: float = 1.0


def _signals_of(condition: str) -> list[str]:
    at = CONDITIONS.index(condition) * PER_CONDITION
    return SIGNALS[at : at + PER_CONDITION]


def affected(fault: Fault) -> list[str]:
    """The signals a fault moves."""
    return {
        "heater": _signals_of("heat"),
        "wear": _signals_of("wear"),
        "sensor": _signals_of("speed")[:3],
        "batch": _signals_of("material"),
    }[fault.kind]


def run(
    seed: int, parts: int = 1500, faults: tuple[Fault, ...] = ()
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Make the parts, and the truth about them."""
    rng = np.random.default_rng(seed)
    order = np.arange(parts)
    minutes = rng.exponential(30, parts).cumsum()
    since_service = order % MAINTENANCE_EVERY
    batch = order // BATCH_SIZE
    oven = np.where(rng.random(parts) < 0.5, "Oven A", "Oven B")
    state = {
        "heat": rng.normal(scale=0.3, size=parts) + 0.25 * (oven == "Oven B"),
        "wear": since_service / MAINTENANCE_EVERY + rng.normal(scale=0.1, size=parts),
        "material": rng.normal(scale=0.5, size=batch.max() + 1)[batch]
        + rng.normal(scale=0.2, size=parts),
        "speed": rng.normal(scale=0.4, size=parts),
        "humidity": np.convolve(rng.normal(size=parts + 49), np.ones(50) / 7, "valid")[:parts],
    }
    measured_offset = np.zeros(parts)
    for fault in faults:
        after = order >= fault.start
        if fault.kind == "heater":
            state["heat"] = state["heat"] + 1.2 * fault.size * after
        elif fault.kind == "wear":
            state["wear"] = (
                state["wear"]
                + 1.5 * fault.size * np.clip(order - fault.start, 0, None) / MAINTENANCE_EVERY
            )
        elif fault.kind == "batch":
            bad = batch == batch[min(fault.start, parts - 1)]
            state["material"] = state["material"] + 1.5 * fault.size * bad
        else:
            measured_offset = measured_offset + 2.0 * fault.size * after
    table: dict[str, Any] = {
        "part": [f"P{seed}-{i + 1:05d}" for i in order],
        "made": pd.Timestamp("2032-03-01") + pd.to_timedelta(minutes.round(), unit="min"),
    }
    for c, condition in enumerate(CONDITIONS):
        for k, name in enumerate(_signals_of(condition)):
            values = (
                20
                + 5 * c
                + (1 - 0.1 * k) * state[condition] * 2
                + rng.normal(scale=0.5, size=parts)
            )
            if condition == "speed" and k < 3:
                values = values + measured_offset
            if k == 5:  # One signal in each family is sometimes not measured.
                values[rng.random(parts) < 0.1] = np.nan
            table[name] = values.round(4)
    logit = (
        -3.4
        + 1.1 * np.abs(state["heat"])
        + 1.2 * np.clip(state["wear"] - 0.8, 0, None)
        + 0.9 * np.clip(state["material"], 0, None)
    )
    failed = rng.random(parts) < 1 / (1 + np.exp(-logit))
    table |= {
        "oven": oven,
        "batch": [f"Batch {b + 1}" for b in batch],
        "result": np.where(failed, "fail", "pass"),
    }
    truth = {
        "synthetic": True,
        "parts": parts,
        "faults": [
            asdict(f)
            | {"signals": affected(f), "what": DESCRIPTION[f.kind], "real": f.kind != "sensor"}
            for f in faults
        ],
        "causes_of_failure": [
            "heat, either way from usual",
            "wear past 80% of a service interval",
            "material above usual",
        ],
        "maintenance_every": MAINTENANCE_EVERY,
        "batch_size": BATCH_SIZE,
    }
    return pd.DataFrame(table), truth
