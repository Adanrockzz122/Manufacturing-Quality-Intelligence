"""Simulated lines, so that tools which need more than SECOM has can be shown. Always labelled.

Nothing is taken from SECOM or from any real plant. Names such as "Press 2" are made up.
"""

import numpy as np
import pandas as pd

NAMES = ("pressure", "temperature", "flow", "torque", "thickness", "speed", "current", "humidity")


def simulated_line(seed: int, parts: int = 1200, shared_event: int | None = 700) -> pd.DataFrame:
    """One line with a worn press, a batch of material each week and a change on one day."""
    rng = np.random.default_rng(seed)
    order = np.arange(parts)
    minutes = rng.exponential(75, parts).cumsum()
    press = rng.choice(["Press 1", "Press 2", "Press 3"], parts)
    crew = np.array(["Early", "Late", "Night"])[(minutes // 480).astype(int) % 3]
    batch = np.array([f"Batch {int(m // 10080) + 1}" for m in minutes])
    hidden = rng.normal(size=(parts, 6))
    table: dict[str, object] = {
        "part": [f"L{seed}-{i:05d}" for i in order + 1],
        "made": pd.Timestamp("2031-01-06") + pd.to_timedelta(minutes.round(), unit="min"),
    }
    moved = order >= shared_event if shared_event is not None else np.zeros(parts, dtype=bool)
    for number in range(48):
        source = number % 6
        level = 10.0 * (1 + number % 5)
        values = level + hidden[:, source] + rng.normal(scale=0.4, size=parts)
        if source in (1, 2, 4):
            values += 1.6 * moved
        if source == 0:
            values += 1.1 * (press == "Press 2")
        if number % 9 == 8:
            values[rng.random(parts) < 0.15] = np.nan
        table[f"{NAMES[number % 8]} {number // 8 + 1}"] = values.round(4)
    risk = 0.04 + 0.11 * (press == "Press 2") + 0.03 * moved
    table |= {
        "press": press,
        "crew": crew,
        "batch": batch,
        "result": np.where(rng.random(parts) < risk, "scrap", "good"),
    }
    return pd.DataFrame(table)
