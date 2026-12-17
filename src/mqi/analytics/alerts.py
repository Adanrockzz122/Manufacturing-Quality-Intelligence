"""Alert rules as data, replayed over the timeline, and what the same rule does by chance."""

from dataclasses import dataclass
from functools import cached_property
from typing import Any, Literal

import numpy as np

RUN = 14
LEARN = 28
SCATTERS = 40


@dataclass(frozen=True)
class Rule:
    """Alert when enough families have moved far enough, for long enough.

    A family has moved when the median of its latest run of parts lies `distance` standard
    errors or more from what earlier runs give, for `hold` runs in a row.
    """

    distance: float
    hold: int
    families: int
    watch: Literal["readings", "measuring"] = "readings"


class Timeline:
    """Runs of parts, summed up once, so that any rule can be replayed quickly."""

    def __init__(self, values: np.ndarray, seed: int) -> None:
        """Columns are one signal for each family."""
        self.runs = len(values) // RUN
        if self.runs <= LEARN + 1:
            raise ValueError(f"at least {(LEARN + 2) * RUN} parts are needed")
        cut = values[: self.runs * RUN].reshape(self.runs, RUN, -1)
        self.share = np.isnan(cut).mean(axis=1)
        filled = np.where(np.isnan(cut).all(axis=1, keepdims=True), 0, cut)
        self.level = np.where(np.isnan(cut).all(axis=1), np.nan, np.nanmedian(filled, axis=1))
        self.seed = seed
        self.learning = LEARN * RUN

    @staticmethod
    def _distance(table: np.ndarray) -> np.ndarray:
        """How far each run lies from all runs before it, in standard deviations of those runs.

        Each run is already a median, so single extreme parts do not reach this far.
        """
        known = ~np.isnan(table)
        filled = np.where(known, table, 0)
        count, total, squares = (
            np.vstack([np.zeros(table.shape[1]), np.cumsum(x, axis=0)[:-1]])
            for x in (known.astype(float), filled, filled**2)
        )
        n = np.maximum(count, 1)
        variance = squares / n - (total / n) ** 2
        usable = known & (count >= LEARN // 2) & (variance > 1e-12 * np.maximum(1, squares / n))
        result = np.zeros_like(table)
        np.divide(
            np.abs(filled - total / n), np.sqrt(np.maximum(variance, 0)), result, where=usable
        )
        result[:LEARN] = 0
        return result

    @cached_property
    def tables(self) -> dict[str, np.ndarray]:
        return {"readings": self._distance(self.level), "measuring": self.share}

    @cached_property
    def scattered(self) -> list[dict[str, np.ndarray]]:
        """The same runs in random orders: production that varies as much, but never changes."""
        rng = np.random.default_rng(self.seed)
        orders = [rng.permutation(self.runs) for _ in range(SCATTERS)]
        return [
            {"readings": self._distance(self.level[o]), "measuring": self.share[o]} for o in orders
        ]

    def alerts(self, rule: Rule) -> list[dict[str, Any]]:
        """The runs at which the rule starts to apply."""
        return _apply(rule, self.tables[rule.watch])

    def by_chance(self, rule: Rule) -> list[int]:
        return [len(_apply(rule, tables[rule.watch])) for tables in self.scattered]


def _apply(rule: Rule, table: np.ndarray) -> list[dict[str, Any]]:
    if rule.watch == "measuring":
        # Shares of missing parts, compared with the runs just before, in steps of ten points.
        moved = np.zeros(table.shape, dtype=bool)
        for run in range(LEARN, len(table)):
            usual = np.median(table[run - LEARN : run], axis=0)
            moved[run] = np.abs(table[run] - usual) >= rule.distance / 10
    else:
        moved = table >= rule.distance
    held = moved.copy()
    for back in range(1, rule.hold):
        held[back:] &= moved[:-back]
        held[:back] = False
    enough = held.sum(axis=1) >= rule.families
    starts = np.flatnonzero(enough & ~np.concatenate([[False], enough[:-1]]))
    return [{"run": int(run), "families": np.flatnonzero(held[run]).tolist()} for run in starts]
