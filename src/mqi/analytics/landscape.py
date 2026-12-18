"""The whole record as one surface: every varying signal against stretches of parts.

Each reading is measured against its own signal's median and spread over the whole record, so
colour means distance from usual. Signals are ordered by family, so that those which move
together sit together. The same picture with the parts shuffled is offered beside it, because
people see patterns in noise.
"""

import itertools
from typing import Any

import numpy as np
import pandas as pd

CLIP = 4.0


def landscape(
    parts: pd.DataFrame,
    order: list[str],
    start: int,
    end: int,
    bins: int,
    shuffled: bool = False,
    seed: int = 0,
) -> dict[str, Any]:
    """Medians of standardised readings in `bins` stretches of parts from `start` to `end`."""
    values = parts[order].to_numpy(dtype=float)
    centre = np.nanmedian(values, axis=0)
    low, high = np.nanquantile(values, [0.25, 0.75], axis=0)
    spread = np.where(high > low, (high - low) / 1.349, 1.0)
    standard = np.clip((values - centre) / spread, -CLIP, CLIP)
    chosen = np.arange(start, end)
    if shuffled:
        # The same number of parts, drawn from anywhere in the record and put in random order.
        chosen = np.random.default_rng(seed).permutation(len(parts))[: end - start]
    edges = np.linspace(0, len(chosen), min(bins, len(chosen)) + 1).round().astype(int)
    with np.errstate(all="ignore"):
        cells = np.array(
            [
                [
                    float(np.nanmedian(column)) if np.isfinite(column).any() else np.nan
                    for column in standard[chosen[a:b]].T
                ]
                for a, b in itertools.pairwise(edges)
            ]
        ).T
    firsts = chosen[edges[:-1]]
    return {
        "shuffled": shuffled,
        "signals": order,
        "start": start,
        "end": end,
        # A shuffled picture has no order in time, so its stretches are not named.
        "parts": [] if shuffled else [int(p) for p in parts["part_id"].to_numpy()[firsts]],
        "dates": []
        if shuffled
        else [pd.Timestamp(t).isoformat() for t in parts["tested_at"].to_numpy()[firsts]],
        "cells": [
            [None if not np.isfinite(v) else round(float(v), 2) for v in row] for row in cells
        ],
    }


def family_order(families: list[dict[str, Any]], varying: list[str]) -> list[str]:
    """Signals family by family, largest first, then any left over in file order."""
    seen: list[str] = []
    for family in sorted(families, key=lambda f: -len(f["signals"])):
        seen += [s for s in family["signals"] if s in varying and s not in seen]
    return seen + [s for s in varying if s not in seen]
