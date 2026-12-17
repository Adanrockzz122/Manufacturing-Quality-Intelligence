"""Signals that move together, so that repetition is not mistaken for evidence."""

from typing import Any

import numpy as np
import pandas as pd
from scipy import cluster, spatial

from mqi.analytics.signals import varying_signals
from mqi.data.columns import SIGNALS
from mqi.data.periods import time_blocks

TIGHT = 0.95
LOOSE = 0.8
RESAMPLES = 20


def rank_correlation(values: pd.DataFrame, within: np.ndarray | None = None) -> np.ndarray:
    """Absolute rank correlation over the parts that have both values.

    With blocks, ranks are taken inside each, so a slow drift that two signals share does not
    count as moving together.
    """
    ranks = values.rank(pct=True) if within is None else values.groupby(within).rank(pct=True)
    present = ranks.notna().to_numpy(dtype=float)
    centred = np.nan_to_num((ranks - ranks.mean()).to_numpy())
    squares = (centred**2).T @ present
    size = np.sqrt(squares * squares.T)
    shared = present.T @ present
    result = np.zeros_like(size)
    np.divide(np.abs(centred.T @ centred), size, out=result, where=(size > 1e-9) & (shared >= 30))
    return np.asarray(np.minimum(result, 1.0))


def cluster_signals(correlation: np.ndarray, threshold: float) -> np.ndarray:
    """Average linkage: a signal joins a family if it resembles the family, not just one member."""
    if len(correlation) < 2:
        return np.zeros(len(correlation), dtype=int)
    distance = 1 - np.clip((correlation + correlation.T) / 2, 0, 1)
    np.fill_diagonal(distance, 0)
    tree = cluster.hierarchy.linkage(spatial.distance.squareform(distance, checks=False), "average")
    return np.asarray(cluster.hierarchy.fcluster(tree, 1 - threshold, "distance")) - 1


def families(parts: pd.DataFrame, seed: int, signals: list[str] = SIGNALS) -> list[dict[str, Any]]:
    """Every varying signal belongs to one family, often alone. Largest first.

    Stability is how often two members stay together when parts are resampled.
    """
    varying = varying_signals(parts, signals)
    values = parts[varying].reset_index(drop=True)
    blocks = time_blocks(len(values))
    correlation = rank_correlation(values, blocks)
    labels = cluster_signals(correlation, LOOSE)
    together = np.zeros_like(correlation)
    rng = np.random.default_rng(seed)
    for _ in range(RESAMPLES):
        chosen = np.sort(rng.choice(len(values), len(values) // 2, replace=False))
        again = cluster_signals(rank_correlation(values.iloc[chosen], blocks[chosen]), LOOSE)
        together += again[:, None] == again[None, :]
    together /= RESAMPLES
    result = []
    for label in np.unique(labels):
        members = np.flatnonzero(labels == label)
        inside = correlation[np.ix_(members, members)]
        pairs = np.triu_indices(len(members), 1)
        alone = len(members) == 1
        result.append(
            {
                "signals": [varying[i] for i in members],
                # The member most like the others stands for them.
                "representative": varying[members[int(inside.sum(axis=0).argmax())]],
                "likeness": 1.0 if alone else float(inside[pairs].mean()),
                "stability": 1.0
                if alone
                else float(together[np.ix_(members, members)][pairs].mean()),
            }
        )
    result.sort(key=lambda f: (-len(f["signals"]), f["signals"][0]))
    return [{"family": number, **f} for number, f in enumerate(result, start=1)]


def twins(parts: pd.DataFrame, signals: list[str] = SIGNALS) -> dict[str, list[str]]:
    """For each signal, the others that nearly repeat it over the whole record."""
    varying = varying_signals(parts, signals)
    alike = rank_correlation(parts[varying]) >= TIGHT
    np.fill_diagonal(alike, False)
    return {
        signal: [varying[i] for i in np.flatnonzero(row)]
        for signal, row in zip(varying, alike, strict=True)
        if row.any()
    }
