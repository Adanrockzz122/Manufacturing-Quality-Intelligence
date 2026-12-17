"""Cross-examine a claim: the questions that most false findings fail.

Each question has an answer worked out from the data, and a reading: it holds, it fails, or the
data cannot tell. The verdict is the first failure. Passing every question is not proof of a
cause, and the sceptic never says that it is.
"""

from collections.abc import Callable
from dataclasses import asdict, dataclass
from typing import Any, Literal

import numpy as np
import pandas as pd
from scipy import stats

from mqi.analytics.compare import compare
from mqi.analytics.families import rank_correlation
from mqi.analytics.monitoring import MATERIAL_SHIFT, shift_indices, stability_index
from mqi.analytics.power import failures_needed
from mqi.analytics.signals import compare_outcomes
from mqi.data.columns import FAILED
from mqi.data.periods import time_blocks

Reading = Literal["holds", "fails", "unclear"]
EARLIER = 0.7
RUN = 28
REDRAWS = 400
LIMIT = 0.05


@dataclass(frozen=True)
class Answer:
    question: str
    reading: Reading
    answer: str


@dataclass(frozen=True)
class Verdict:
    claim: str
    verdict: str
    survived: bool
    answers: list[Answer]

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


def _judge(claim: str, questions: list[tuple[str, Callable[[], tuple[Reading, str]]]]) -> Verdict:
    """Every question is asked, also after a failure, so that nothing is left out."""
    answers = [Answer(question, *ask()) for question, ask in questions]
    failed = next((a for a in answers if a.reading == "fails"), None)
    unclear = next((a for a in answers if a.reading == "unclear"), None)
    if failed:
        verdict = f"It does not stand. {failed.answer}"
    elif unclear:
        verdict = f"It cannot be settled with this data. {unclear.answer}"
    else:
        verdict = "It survived every question asked here. That is not proof of a cause."
    return Verdict(claim, verdict, failed is None and unclear is None, answers)


class Sceptic:
    """Keeps what is the same for every claim, so that a second claim is answered quickly."""

    def __init__(self, parts: pd.DataFrame, signals: list[str], seed: int) -> None:
        self.parts = parts.reset_index(drop=True)
        self.signals = signals
        self.seed = seed
        self.failed = self.parts[FAILED].to_numpy()
        self.periods = time_blocks(len(parts))
        self.cut = int(EARLIER * len(parts))
        self._tables: dict[str, pd.DataFrame] = {}

    def _outcomes(self, which: str) -> pd.DataFrame:
        if which not in self._tables:
            chosen = {
                "raw": (self.parts, None),
                "within": (self.parts, self.periods),
                "earlier": (self.parts[: self.cut], time_blocks(self.cut, 6)),
                "later": (
                    self.parts[self.cut :].reset_index(drop=True),
                    time_blocks(len(self.parts) - self.cut, 3),
                ),
            }[which]
            self._tables[which] = compare_outcomes(*chosen, self.signals)
        return self._tables[which]

    def _repeats(self, signal: str) -> list[str]:
        values = self.parts[self.signals]
        own = rank_correlation(
            pd.concat([values[[signal]], values.drop(columns=signal)], axis=1), self.periods
        )[0]
        names = [signal, *(s for s in self.signals if s != signal)]
        return [names[i] for i in np.flatnonzero(own >= 0.8) if i > 0]

    def differs_in_failures(self, signal: str) -> Verdict:
        """Claim: this signal reads differently in failed parts."""
        raw, within = (self._outcomes(name) for name in ("raw", "within"))
        if signal not in raw.index:
            raise ValueError(f"{signal} never changes")
        effect = float(raw["effect"][signal])
        side = "higher" if effect > 0.5 else "lower"

        def chance() -> tuple[Reading, str]:
            p = float(raw["p"][signal])
            found = f"The AUC is {effect:.3f}, where 0.5 is no difference (p {_p(p)})."
            return ("holds" if p < LIMIT else "fails"), found

        def calendar() -> tuple[Reading, str]:
            inside, p = float(within["effect"][signal]), float(within["p"][signal])
            text = (
                "Compared only with parts from the same period, the AUC is "
                f"{inside:.3f} (p {_p(p)})."
            )
            same = (inside - 0.5) * (effect - 0.5) > 0
            return ("holds" if p < LIMIT and same else "fails"), text

        def tries() -> tuple[Reading, str]:
            q = float(within["q"][signal])
            return (
                "holds" if q < LIMIT else "fails",
                f"Allowing for {len(within)} signals that could have been picked, "
                f"p becomes {_p(q)}.",
            )

        def neighbours() -> tuple[Reading, str]:
            p = self._slid(signal)
            return (
                "holds" if p < LIMIT else "fails",
                "Sliding the results along the timeline keeps their clusters and breaks the link. "
                f"It gives as large a difference with probability {_p(p)}.",
            )

        def lasts() -> tuple[Reading, str]:
            return self._lasts(signal)

        def repeats() -> tuple[Reading, str]:
            alike = self._repeats(signal)
            if not alike:
                return "holds", "No other signal repeats it."
            return (
                "holds",
                f"It moves with {_list(alike)}. What they show together counts once.",
            )

        return _judge(
            f"{signal} reads {side} in failed parts",
            [
                ("Could it be chance?", chance),
                ("Is it only the calendar?", calendar),
                ("Is it one of many tries?", tries),
                ("Do clusters of failures explain it?", neighbours),
                ("Did it last in later parts?", lasts),
                ("Is it a repeat of another signal?", repeats),
            ],
        )

    def _slid(self, signal: str) -> float:
        """The within-period effect against results moved along the timeline by many amounts."""
        values = self.parts[signal].to_numpy(dtype=float)
        n = len(values)
        observed = abs(_effect(values, self.failed, self.periods) - 0.5)
        steps = np.linspace(RUN, n - RUN, min(REDRAWS, n - 2 * RUN), dtype=int)
        others = [
            abs(_effect(values, np.roll(self.failed, step), self.periods) - 0.5) for step in steps
        ]
        return float((1 + (np.array(others) >= observed).sum()) / (1 + len(steps)))

    def _lasts(self, signal: str) -> tuple[Reading, str]:
        earlier, later = (self._outcomes(name) for name in ("earlier", "later"))
        failures = int(self.failed[self.cut :].sum())
        if signal not in earlier.index or signal not in later.index or failures < 5:
            return "unclear", "Too few later parts failed to look."
        before, after = float(earlier["effect"][signal]), float(later["effect"][signal])
        p = float(later["p"][signal]) / 2
        same = (before - 0.5) * (after - 0.5) > 0
        text = (
            f"The AUC was {before:.3f} in the first {self.cut} parts and {after:.3f} in the "
            f"{len(self.parts) - self.cut} after them, which hold {failures} failures."
        )
        if same and p < LIMIT:
            return "holds", text
        needed = failures_needed(max(abs(before - 0.5), 0.02) + 0.5)
        if same and failures < needed:
            return "unclear", f"{text} To confirm such a difference takes about {needed} failures."
        return "fails", f"It did not last. {text}"

    def shifted(self, signal: str, period: int) -> Verdict:
        """Claim: this signal moved in this period, compared with everything before."""
        if not 1 <= period <= int(self.periods.max()):
            raise ValueError("choose a period after the first")
        values = self.parts[self.signals].to_numpy(dtype=float)
        before, now = self.periods < period, self.periods == period
        column = self.signals.index(signal)
        x = values[:, column]
        if np.isnan(x[before]).all():
            raise ValueError(f"{signal} was never measured before this period")
        table = compare(values, np.flatnonzero(before), np.flatnonzero(now))
        row = table.iloc[column]

        def size() -> tuple[Reading, str]:
            return (
                "holds" if row["index"] > MATERIAL_SHIFT else "fails",
                f"The shift index is {row['index']:.2f}, and {MATERIAL_SHIFT} counts as material.",
            )

        def tries() -> tuple[Reading, str]:
            return (
                "holds" if row["shifted"] else "fails",
                f"It {'still stands' if row['shifted'] else 'no longer stands'} after allowing "
                f"for {len(table)} signals tested at once.",
            )

        def wandering() -> tuple[Reading, str]:
            p = self._scattered(x, before, now, float(row["index"]))
            return (
                "holds" if p < LIMIT else "fails",
                "Scattered stretches of the same length move as far with probability "
                + _p(p)
                + ".",
            )

        def readings() -> tuple[Reading, str]:
            if row["readings_shifted"]:
                return "holds", "The readings moved by themselves."
            if row["measuring_changed"]:
                return (
                    "fails",
                    "Only how often it was measured changed: "
                    f"{row['missing_before']:.0%} missing before, {row['missing']:.0%} now.",
                )
            return "unclear", "The readings alone do not pass the limit."

        def extremes() -> tuple[Reading, str]:
            trimmed = x.copy()
            for chosen in (before, now):
                low, high = np.nanquantile(x[chosen], [0.05, 0.95])
                trimmed[chosen & ((x < low) | (x > high))] = np.nan
            index, p = stability_index(
                *(trimmed[chosen][~np.isnan(trimmed[chosen])] for chosen in (before, now))
            )
            holds = index > MATERIAL_SHIFT and p < LIMIT
            return (
                "holds" if holds else "fails",
                "Without the most extreme twentieth of readings at each end, the index is "
                f"{index:.2f}.",
            )

        def lasts() -> tuple[Reading, str]:
            if period == int(self.periods.max()):
                return (
                    "unclear",
                    "It is the latest period, so nobody can say yet whether it lasted.",
                )
            index, p = stability_index(x[before], x[self.periods == period + 1])
            holds = index > MATERIAL_SHIFT and p < LIMIT
            return (
                "holds" if holds else "fails",
                f"In the next period the index against the same past is {index:.2f}.",
            )

        def repeats() -> tuple[Reading, str]:
            alike = self._repeats(signal)
            return (
                "holds",
                f"It moves with {_list(alike)}. Their shifts are one event."
                if alike
                else "No other signal repeats it.",
            )

        return _judge(
            f"{signal} shifted in period {period + 1}",
            [
                ("Is it large enough to matter?", size),
                ("Is it one of many tries?", tries),
                ("Does the process wander that far anyway?", wandering),
                ("Did the readings move, or the measuring?", readings),
                ("Do a few extreme parts explain it?", extremes),
                ("Is it still there afterwards?", lasts),
                ("Is it a repeat of another signal?", repeats),
            ],
        )

    def _scattered(
        self, x: np.ndarray, before: np.ndarray, now: np.ndarray, observed: float
    ) -> float:
        rng = np.random.default_rng(self.seed)
        pool = x[before | now]
        runs = np.arange(len(pool)) // RUN
        wanted = max(1, round(now.sum() / RUN))
        larger = 0
        for _ in range(REDRAWS):
            chosen = np.isin(runs, rng.choice(runs.max() + 1, wanted, replace=False))
            larger += bool(shift_indices(pool[~chosen, None], pool[chosen, None])[0] >= observed)
        return (1 + larger) / (1 + REDRAWS)


def _effect(values: np.ndarray, failed: np.ndarray, blocks: np.ndarray) -> float:
    """Chance that a failed part reads higher than a passed one from the same block."""
    wins = weights = 0.0
    for block in np.unique(blocks):
        chosen = (blocks == block) & ~np.isnan(values)
        x, y = values[chosen], failed[chosen]
        bad = int(y.sum())
        if bad in (0, len(y)):
            continue
        u = stats.rankdata(x)[y].sum() - bad * (bad + 1) / 2
        wins += u / (len(y) + 1)
        weights += bad * (len(y) - bad) / (len(y) + 1)
    return wins / weights if weights else 0.5


def _p(p: float) -> str:
    return "below 0.001" if p < 0.001 else f"{p:.3f}"


def _list(names: list[str]) -> str:
    if len(names) > 6:
        return f"{', '.join(names[:6])} and {len(names) - 6} more"
    return " and ".join(filter(None, [", ".join(names[:-1]), names[-1]]))
