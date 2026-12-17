"""Check the two monitoring claims against harder questions.

The questions, tests and readings were fixed in docs/ANALYTICS.md before this was first run.
Nothing here uses or changes the risk model.
"""

from dataclasses import asdict, dataclass
from typing import Any

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

from mqi.analytics.monitoring import (
    MATERIAL_SHIFT,
    shift_indices,
    shifted_signals,
    stability_index,
)
from mqi.data.columns import FAILED, SIGNALS
from mqi.data.periods import time_blocks

# Found in the earliest 70% of parts, before the rest was looked at: docs/EDA_FINDINGS.md.
EXPLORED_PARTS = 1096
EXPLORED_SIGNALS = ("S022", "S060", "S198", "S206", "S334", "S342", "S470", "S478")
LATER_BLOCKS = 3
RUN_LENGTHS = (14, 28, 49)
MAIN_RUN = 28


@dataclass(frozen=True)
class Settings:
    permutations: int = 10_000
    redraws: int = 400
    resamples: int = 2_000
    seed: int = 42


def links_replicate(parts: pd.DataFrame, settings: Settings) -> dict[str, Any]:
    """Do the signals found in the earliest parts still read higher in later failures?

    All eight read higher in failed parts when found. The test is their average effect in the
    remaining parts, against shuffling the results within periods. One test, so no adjustment.
    """
    later = parts.iloc[EXPLORED_PARTS:].reset_index(drop=True)
    blocks = time_blocks(len(later), LATER_BLOCKS)
    signals = list(EXPLORED_SIGNALS)
    keep = [FAILED, *signals]

    def average(table: pd.DataFrame) -> float:
        return float(_effects(table, blocks, signals).mean())

    effects = _effects(later[keep], blocks, signals)
    observed = float(effects.mean())
    rng = np.random.default_rng(settings.seed)
    chance = []
    failed = later[FAILED].to_numpy()
    for _ in range(settings.permutations):
        shuffled = failed.copy()
        for block in np.unique(blocks):
            members = np.flatnonzero(blocks == block)
            shuffled[members] = failed[rng.permutation(members)]
        chance.append(average(later[keep].assign(**{FAILED: shuffled})))
    # Added after the first run, to show how large an effect the later parts still allow.
    resampled = []
    for _ in range(settings.resamples):
        chosen = np.concatenate(
            [
                rng.choice(np.flatnonzero(blocks == b), (blocks == b).sum())
                for b in np.unique(blocks)
            ]
        )
        resampled.append(float(_effects(later[keep].iloc[chosen], blocks[chosen], signals).mean()))
    low, high = np.quantile(resampled, [0.025, 0.975])
    return {
        "signals": len(signals),
        "parts": len(later),
        "failures": int(failed.sum()),
        "average_effect": observed,
        "average_effect_low": float(low),
        "average_effect_high": float(high),
        "p": float((1 + (np.array(chance) >= observed).sum()) / (1 + settings.permutations)),
        "chance_95th_percentile": float(np.quantile(chance, 0.95)),
        "effects": {signal: float(effects[signal]) for signal in signals},
    }


def _effects(parts: pd.DataFrame, blocks: np.ndarray, signals: list[str]) -> pd.Series:
    """Chance that a failed part reads higher than a passed one from the same block."""
    failed = parts[FAILED].to_numpy()
    wins, weights = np.zeros(len(signals)), np.zeros(len(signals))
    for block in np.unique(blocks):
        chosen = blocks == block
        values, outcome = parts.loc[chosen, signals], failed[chosen]
        ranks = values.rank()
        n_failed = values[outcome].notna().sum().to_numpy()
        n_passed = values[~outcome].notna().sum().to_numpy()
        u = ranks[outcome].sum().to_numpy() - n_failed * (n_failed + 1) / 2
        weight = 1 / (n_failed + n_passed + 1)
        wins += weight * u
        weights += weight * n_failed * n_passed
    return pd.Series(wins / weights, index=signals)


def shifts_against_runs(
    parts: pd.DataFrame,
    run: int,
    settings: Settings,
    n_jobs: int = 1,
    signals: list[str] = SIGNALS,
) -> list[dict[str, Any]]:
    """Is a period more different from the past than scattered stretches of it would be?

    Neighbouring parts are alike, so any short stretch looks unusual. For comparison, the
    timeline so far is cut into runs of consecutive parts. Random runs, as many as fill a
    period, play the part of the period, and the rest play the past.
    """
    periods = time_blocks(len(parts))
    values = parts[signals].to_numpy()
    rows = []
    for period in np.unique(periods)[1:]:
        now, before = periods == period, periods < period
        members = np.flatnonzero(now | before)
        runs = np.arange(len(members)) // run
        wanted = round(now.sum() / run)
        observed = shift_indices(values[before], values[now])
        seeds = np.random.SeedSequence([settings.seed, run, int(period)]).spawn(settings.redraws)
        drawn = np.array(
            Parallel(n_jobs=n_jobs)(
                delayed(_redraw)(values[members], runs, wanted, seed) for seed in seeds
            )
        )
        counts = (drawn > MATERIAL_SHIFT).sum(axis=1)
        count = int((observed > MATERIAL_SHIFT).sum())
        p = (1 + (drawn >= observed).sum(axis=0)) / (1 + settings.redraws)
        rows.append(
            {
                "period": int(period),
                "run": run,
                "over_threshold": count,
                "expected": float(np.median(counts)),
                "expected_low": float(np.quantile(counts, 0.025)),
                "expected_high": float(np.quantile(counts, 0.975)),
                "p": float((1 + (counts >= count).sum()) / (1 + settings.redraws)),
                # Not adjusted for testing many signals: about 5% would pass by chance.
                "signals_beyond_runs": int(((p < 0.05) & (observed > MATERIAL_SHIFT)).sum()),
            }
        )
    return rows


def _redraw(
    values: np.ndarray, runs: np.ndarray, wanted: int, seed: np.random.SeedSequence
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    chosen = np.isin(runs, rng.choice(runs.max() + 1, size=wanted, replace=False))
    return shift_indices(values[~chosen], values[chosen])


def shifts_in_values_alone(parts: pd.DataFrame) -> list[dict[str, int]]:
    """How many signals still shift when only measured values are compared."""
    periods = time_blocks(len(parts))
    rows = []
    for period in np.unique(periods)[1:]:
        before, now = parts[periods < period], parts[periods == period]
        every = int(shifted_signals(before, now)["shifted"].sum())
        tested = 0
        for signal in SIGNALS:
            earlier = before[signal].dropna().to_numpy()
            later = now[signal].dropna().to_numpy()
            if len(earlier) >= 20 and len(later) >= 20:
                index, p = stability_index(earlier, later)
                tested += index > MATERIAL_SHIFT and p < 0.05 / len(SIGNALS)
        rows.append({"period": int(period), "shifted": every, "in_values_alone": int(tested)})
    return rows


def check(parts: pd.DataFrame, settings: Settings, n_jobs: int = 1) -> dict[str, Any]:
    return {
        "settings": asdict(settings),
        "links": links_replicate(parts, settings),
        "shifts": [
            row for run in RUN_LENGTHS for row in shifts_against_runs(parts, run, settings, n_jobs)
        ],
        "values_alone": shifts_in_values_alone(parts),
    }
