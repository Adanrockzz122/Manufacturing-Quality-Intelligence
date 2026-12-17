"""Changes that came together: from hundreds of shifted signals to a few dated events.

Families are counted, not signals, so a group that repeats itself counts once. A date is an
event only if more families changed around it than would by scattering the same changes at
random over the timeline.
"""

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from scipy import cluster, stats

from mqi.analytics.onsets import Change, Plan
from mqi.data.periods import time_blocks

# Changes within this many parts of each other can belong to one event.
REACH = 14
SCATTERS = 2000
MAX_EVENTS = 12


@dataclass(frozen=True)
class Dated:
    """One change of one family, in its readings or in its measuring."""

    position: int
    family: int
    kind: str
    signals: tuple[str, ...]


def dated_changes(
    readings: dict[str, list[Change]], plans: list[Plan], families: list[dict[str, Any]]
) -> list[Dated]:
    """Gradual changes have no date worth grouping by, so they are left out."""
    family_of = {s: int(f["family"]) for f in families for s in f["signals"]}
    found = [
        Dated(change.position, family_of.get(signal, 0), "readings", (signal,))
        for signal, changes in readings.items()
        for change in changes
        if not change.gradual
    ]
    # Plans get numbers of their own, below zero, because a plan spans many families.
    found += [
        Dated(change.position, -number, "measuring", plan.signals)
        for number, plan in enumerate(plans, start=1)
        for change in plan.changes
        if not change.gradual
    ]
    return sorted(found, key=lambda d: d.position)


def group_events(changes: list[Dated], seed: int) -> list[dict[str, Any]]:
    """The busiest dates first, each taking its changes with it, until none stands out."""
    if not changes:
        return []
    rng = np.random.default_rng(seed)
    limit = crowd_limit(changes, rng)
    left = list(changes)
    events: list[dict[str, Any]] = []
    while left and len(events) < MAX_EVENTS:
        centre, members = busiest(left)
        families = {d.family for d in members}
        if len(families) < limit:
            break
        positions = np.array([d.position for d in members])
        events.append(
            {
                "position": int(np.median(positions)),
                "first": int(positions.min()),
                "last": int(positions.max()),
                "families": len(families),
                "readings": sorted({s for d in members if d.kind == "readings" for s in d.signals}),
                "measuring": sorted(
                    {s for d in members if d.kind == "measuring" for s in d.signals}
                ),
            }
        )
        left = [d for d in left if abs(d.position - centre) > REACH]
    for event in events:
        event["limit"] = limit
    return sorted(events, key=lambda e: int(e["position"]))


def busiest(changes: list[Dated]) -> tuple[int, list[Dated]]:
    """The change with the most families around it."""
    positions = np.array([d.position for d in changes])
    families = np.array([d.family for d in changes])
    counts = [len(np.unique(families[np.abs(positions - at) <= REACH])) for at in positions]
    centre = int(positions[int(np.argmax(counts))])
    return centre, [d for d in changes if abs(d.position - centre) <= REACH]


def crowd_limit(changes: list[Dated], rng: np.random.Generator) -> int:
    """More families than this many gather around some date in only 5% of random scatters."""
    low, high = min(d.position for d in changes), max(d.position for d in changes)
    # One draw for each change of a family, however many of its signals show it.
    units = {(d.family, d.position // (2 * REACH)) for d in changes}
    families = np.array([family for family, _ in units])
    most = []
    for _ in range(SCATTERS):
        places = np.sort(rng.integers(low, max(high, low + 1) + 1, len(families)))
        crowd = np.searchsorted(places, places + 2 * REACH, side="right") - np.arange(len(places))
        most.append(int(crowd.max()))
    return int(np.quantile(most, 0.95)) + 1


def operating_states(
    parts: pd.DataFrame, families: list[dict[str, Any]], seed: int, run: int = 28
) -> dict[str, Any]:
    """Stretches of production that look alike, if a grouping exists that can be found again.

    Runs of parts are described by the median rank of one signal per family. The largest
    number of groups is kept that comes out the same from random halves of the families.
    """
    runs = time_blocks(len(parts), max(2, len(parts) // run))
    names = [f["representative"] for f in families]
    ranks = parts[names].rank(pct=True)
    table = ranks.groupby(runs).median().dropna(axis=1, thresh=int(0.9 * (runs.max() + 1)))
    table = table.fillna(table.median())
    levels = table.to_numpy()
    rng = np.random.default_rng(seed)
    tried = {}
    for groups in range(2, 7):
        agreement = []
        for _ in range(40):
            order = rng.permutation(levels.shape[1])
            half = len(order) // 2
            first, second = (
                _cluster(levels[:, chosen], groups) for chosen in (order[:half], order[half:])
            )
            agreement.append(adjusted_rand(first, second))
        tried[groups] = float(np.median(agreement))
    stable = [groups for groups, value in tried.items() if value >= 0.8]
    labels = _cluster(levels, max(stable)) if stable else None
    part = parts["part_id"].to_numpy()
    return {
        "run": run,
        "agreement": [{"states": k, "agreement": v} for k, v in tried.items()],
        "states": len(np.unique(labels)) if labels is not None else 0,
        "runs": []
        if labels is None
        else [
            {
                "start_part": int(part[runs == r][0]),
                "end_part": int(part[runs == r][-1]),
                "start": parts["tested_at"][runs == r].iloc[0].isoformat(),
                "end": parts["tested_at"][runs == r].iloc[-1].isoformat(),
                "state": int(label),
            }
            for r, label in enumerate(labels)
        ],
    }


def _cluster(levels: np.ndarray, groups: int) -> np.ndarray:
    """Ward clustering, with states numbered by first appearance."""
    labels = cluster.hierarchy.fcluster(
        cluster.hierarchy.linkage(levels, "ward"), groups, "maxclust"
    )
    _, first, inverse = np.unique(labels, return_index=True, return_inverse=True)
    return np.asarray(np.argsort(np.argsort(first))[inverse])


def adjusted_rand(first: np.ndarray, second: np.ndarray) -> float:
    """Agreement of two groupings: 1 is the same, 0 is what chance gives."""
    table = stats.contingency.crosstab(first, second).count
    pairs = (table * (table - 1) / 2).sum()
    rows, columns = (
        (total * (total - 1) / 2).sum() for total in (table.sum(axis=1), table.sum(axis=0))
    )
    n = len(first)
    expected = rows * columns / (n * (n - 1) / 2)
    largest = (rows + columns) / 2
    return float((pairs - expected) / (largest - expected)) if largest != expected else 1.0
