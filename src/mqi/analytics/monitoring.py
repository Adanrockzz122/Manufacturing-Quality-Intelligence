"""Detect signals whose distribution has moved away from a reference period."""

import numpy as np
import pandas as pd
from scipy import stats

from mqi.data.columns import SIGNALS

N_BINS = 5
# A widely used convention: below 0.1 is stable, above 0.2 is a material shift.
MATERIAL_SHIFT = 0.2


def stability_index(reference: np.ndarray, current: np.ndarray) -> tuple[float, float]:
    """Population stability index, and the chance of one this large without any shift.

    Bins hold equal shares of the reference, and missing values have a bin of their own.
    With small samples the index is well above zero even when nothing has changed, so the
    probability matters as much as the size. It uses the index's chi-squared approximation.
    """
    index, spread, degrees = _index(reference, current)
    return index, float(stats.chi2.sf(index / spread, degrees)) if degrees else 1.0


def _index(reference: np.ndarray, current: np.ndarray) -> tuple[float, float, int]:
    """The index, its scale without a shift, and its degrees of freedom."""
    edges = np.unique(np.nanquantile(reference, np.linspace(0, 1, N_BINS + 1)[1:-1]))
    before, after = (_counts(values, edges) for values in (reference, current))
    used = (before + after) > 0
    before, after = before[used], after[used]
    if len(before) < 2:
        return 0.0, 1.0, 0
    # Half a part is added to each bin, so an empty bin does not give an infinite index.
    p, q = ((c + 0.5) / (c.sum() + 0.5 * len(c)) for c in (before, after))
    index = float(((q - p) * np.log(q / p)).sum())
    return index, float(1 / before.sum() + 1 / after.sum()), len(before) - 1


def shift_indices(reference: np.ndarray, current: np.ndarray) -> np.ndarray:
    """The index of every column alone. Zero where the reference has nothing to compare with."""
    return np.array(
        [
            0.0 if np.isnan(before).all() else _index(before, after)[0]
            for before, after in zip(reference.T, current.T, strict=True)
        ]
    )


def _counts(values: np.ndarray, edges: np.ndarray) -> np.ndarray:
    present = values[~np.isnan(values)]
    binned = np.bincount(np.searchsorted(edges, present, side="right"), minlength=len(edges) + 1)
    return np.append(binned, len(values) - len(present)).astype(float)


def shifted_signals(
    reference: pd.DataFrame, current: pd.DataFrame, names: list[str] = SIGNALS
) -> pd.DataFrame:
    """Compare every signal with the reference, worst first.

    A shift is reported only if it is both material in size and unlikely to be chance
    after allowing for the number of signals tested.
    """
    signals = [s for s in names if reference[s].notna().any()]
    rows = [stability_index(reference[s].to_numpy(), current[s].to_numpy()) for s in signals]
    result = pd.DataFrame(rows, index=signals, columns=["index", "p"])
    result["q"] = stats.false_discovery_control(result["p"])
    result["shifted"] = (result["index"] > MATERIAL_SHIFT) & (result["q"] < 0.05)
    return result.sort_values("index", ascending=False)


def replay(
    parts: pd.DataFrame, periods: np.ndarray, names: list[str] = SIGNALS
) -> dict[int, pd.DataFrame]:
    """Replay the timeline: compare each period with all the periods before it."""
    return {
        int(period): shifted_signals(parts[periods < period], parts[periods == period], names)
        for period in np.unique(periods)[1:]
    }


def shifts_by_period(found: dict[int, pd.DataFrame], periods: np.ndarray) -> pd.DataFrame:
    """How many signals shifted in each period, and the five that moved most."""
    rows = {
        period: {
            "parts": int((periods == period).sum()),
            "shifted": int(signals["shifted"].sum()),
            "compared": len(signals),
            "worst": tuple(signals.index[signals["shifted"]][:5]),
        }
        for period, signals in found.items()
    }
    return pd.DataFrame.from_dict(rows, orient="index")


def signal_shifts(found: dict[int, pd.DataFrame]) -> pd.DataFrame:
    """How far every signal moved in each period, in long form."""
    frames = [
        signals.rename_axis("signal")
        .reset_index()
        .rename(columns={"index": "shift_index"})
        .assign(period=period)
        for period, signals in found.items()
    ]
    return pd.concat(frames, ignore_index=True)[["signal", "period", "shift_index", "shifted"]]
