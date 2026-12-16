"""How signals relate to failure, to time and to each other.

Every comparison across signals returns a q-value: the p-value adjusted with
Benjamini-Hochberg for having tested hundreds of signals at once.
"""

import numpy as np
import pandas as pd
from scipy import sparse, stats

from mqi.data.columns import FAILED, SIGNALS

Z_95 = float(stats.norm.ppf(0.975))


def wilson_interval(failures: int, parts: int) -> tuple[float, float]:
    """95% interval for a failure rate. Reliable for small counts, unlike the textbook one."""
    if parts == 0:
        return 0.0, 1.0
    rate = failures / parts
    scale = 1 + Z_95**2 / parts
    centre = (rate + Z_95**2 / (2 * parts)) / scale
    half = Z_95 * np.sqrt(rate * (1 - rate) / parts + Z_95**2 / (4 * parts**2)) / scale
    return max(0.0, float(centre - half)), min(1.0, float(centre + half))


def failure_rates(parts: pd.DataFrame, by: pd.Series) -> pd.DataFrame:
    """Failure rate and interval for each group of parts."""
    groups = parts.groupby(by)[FAILED]
    counts = pd.DataFrame({"parts": groups.size(), "failures": groups.sum()})
    intervals = [wilson_interval(int(f), int(n)) for n, f in counts.itertuples(index=False)]
    low, high = zip(*intervals, strict=True)
    return counts.assign(rate=counts["failures"] / counts["parts"], low=low, high=high)


def time_blocks(n_parts: int, n_blocks: int) -> np.ndarray:
    """Label parts, already in time order, with equally sized consecutive blocks."""
    return np.arange(n_parts) * n_blocks // n_parts


def varying_signals(parts: pd.DataFrame) -> list[str]:
    """Signals with at least two different values."""
    distinct = parts[SIGNALS].nunique()
    return distinct.index[distinct > 1].tolist()


def compare_outcomes(parts: pd.DataFrame, blocks: np.ndarray | None = None) -> pd.DataFrame:
    """Compare each signal between failed and passed parts.

    The effect is the chance that a failed part has the higher value (0.5 means no
    difference), which is also the AUC of the signal alone. With blocks, parts are
    compared only with others from the same block, so a signal that merely drifts over
    time, as the failure rate does, no longer looks related to failure.
    """
    labels = np.zeros(len(parts), dtype=int) if blocks is None else np.asarray(blocks)
    failed = parts[FAILED].to_numpy()
    rows = {
        signal: _van_elteren(parts[signal].to_numpy(), failed, labels)
        for signal in varying_signals(parts)
    }
    result = pd.DataFrame.from_dict(rows, orient="index", columns=["effect", "p"])
    return _with_q(result)


def _van_elteren(values: np.ndarray, failed: np.ndarray, blocks: np.ndarray) -> tuple[float, float]:
    """Rank-sum test combined over blocks, with the effect averaged the same way."""
    score = variance = wins = weight_total = 0.0
    for block in np.unique(blocks):
        chosen = (blocks == block) & ~np.isnan(values)
        x, y = values[chosen], failed[chosen]
        n, n_failed = len(x), int(y.sum())
        n_passed = n - n_failed
        if n_failed == 0 or n_passed == 0:
            continue
        ranks = stats.rankdata(x)
        pairs = n_failed * n_passed
        u = ranks[y].sum() - n_failed * (n_failed + 1) / 2
        _, ties = np.unique(x, return_counts=True)
        tie_term = (ties**3 - ties).sum() / (n * (n - 1))
        weight = 1 / (n + 1)
        score += weight * (u - pairs / 2)
        variance += weight**2 * pairs / 12 * (n + 1 - tie_term)
        wins += weight * u
        weight_total += weight * pairs
    if variance == 0:
        return 0.5, 1.0
    return wins / weight_total, float(2 * stats.norm.sf(abs(score) / np.sqrt(variance)))


def drift(parts: pd.DataFrame) -> pd.DataFrame:
    """Rank correlation of each signal with time order."""
    order = np.arange(len(parts))
    rows = {}
    for signal in varying_signals(parts):
        present = parts[signal].notna().to_numpy()
        if parts.loc[present, signal].nunique() < 2 or present.sum() < 3:
            rows[signal] = (0.0, 1.0)
            continue
        result = stats.spearmanr(parts[signal].to_numpy()[present], order[present])
        rows[signal] = (float(result.statistic), float(result.pvalue))
    return _with_q(pd.DataFrame.from_dict(rows, orient="index", columns=["correlation", "p"]))


def missingness(parts: pd.DataFrame) -> pd.DataFrame:
    """Compare failure rates with and without a value, once per distinct missing pattern.

    Signals that are always missing together carry the same information, so they are
    tested once and listed together.
    """
    absent = parts[SIGNALS].isna()
    absent = absent.loc[:, absent.any() & ~absent.all()]
    failed = parts[FAILED].to_numpy()
    rows = []
    for _, signals in absent.T.groupby(absent.T.apply(tuple, axis=1), sort=False):
        missing = signals.iloc[0].to_numpy()
        table = [
            [int((missing & failed).sum()), int((missing & ~failed).sum())],
            [int((~missing & failed).sum()), int((~missing & ~failed).sum())],
        ]
        rows.append(
            {
                "signals": tuple(signals.index),
                "missing": int(missing.sum()),
                "rate_missing": table[0][0] / missing.sum(),
                "rate_present": table[1][0] / (~missing).sum(),
                "p": float(stats.fisher_exact(table).pvalue),
            }
        )
    return _with_q(pd.DataFrame(rows))


def correlated_groups(parts: pd.DataFrame, threshold: float = 0.95) -> list[list[str]]:
    """Groups of signals linked by rank correlations at or above the threshold."""
    signals = varying_signals(parts)
    correlation = parts[signals].rank().corr(min_periods=30).abs().to_numpy()
    linked = sparse.csr_matrix(np.nan_to_num(correlation) >= threshold)
    count, labels = sparse.csgraph.connected_components(linked, directed=False)
    groups = [[s for s, g in zip(signals, labels, strict=True) if g == k] for k in range(count)]
    return sorted((g for g in groups if len(g) > 1), key=len, reverse=True)


def _with_q(result: pd.DataFrame) -> pd.DataFrame:
    return result.assign(q=stats.false_discovery_control(result["p"])).sort_values("p")
