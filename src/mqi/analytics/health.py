"""How well the risk scores held up, for each group of parts scored by one model."""

from collections.abc import Callable

import numpy as np
import pandas as pd

from mqi.analytics.signals import failure_rates
from mqi.data.columns import FAILED
from mqi.models.metrics import Estimate, recall_at, roc_auc

RESAMPLES = 1000


def model_health(scored: pd.DataFrame, seed: int) -> pd.DataFrame:
    """Predicted against actual failures, and the ROC-AUC, per scoring model in time order."""
    rows = []
    for name, group in scored.groupby("scored_by", sort=False):
        risk, failed = group["risk"].to_numpy(), group[FAILED].to_numpy()
        auc = bootstrap(failed, risk, roc_auc, seed)
        rows.append(
            {
                "scored_by": name,
                "parts": len(group),
                "failures": int(failed.sum()),
                "predicted_rate": float(risk.mean()),
                "actual_rate": float(failed.mean()),
                "roc_auc": auc.value,
                "roc_auc_low": auc.low,
                "roc_auc_high": auc.high,
            }
        )
    return pd.DataFrame(rows)


def calibration_groups(scored: pd.DataFrame, groups: int = 5) -> pd.DataFrame:
    """Predicted against actual failure rates, for equal groups from lowest to highest risk.

    With few failures, each group's actual rate is uncertain, so it comes with an interval.
    """
    order = scored["risk"].rank(method="first")
    group = ((order - 1) * groups // len(scored)).astype(int)
    rates = failure_rates(scored, group)
    return rates.assign(predicted=scored["risk"].groupby(group).mean())


def recall_for_share(scored: pd.DataFrame, share: float, seed: int) -> Estimate:
    """Share of failures found by inspecting the riskiest parts, with a 95% interval."""
    return bootstrap(scored[FAILED].to_numpy(), scored["risk"].to_numpy(), recall_at(share), seed)


def bootstrap(
    failed: np.ndarray,
    risk: np.ndarray,
    measure: Callable[[np.ndarray, np.ndarray], float],
    seed: int,
) -> Estimate:
    """The measure with an interval from resampling parts."""
    rng = np.random.default_rng(seed)
    draws: list[float] = []
    while len(draws) < RESAMPLES:
        chosen = rng.integers(0, len(failed), size=len(failed))
        if failed[chosen].any() and not failed[chosen].all():
            draws.append(measure(failed[chosen], risk[chosen]))
    low, high = np.quantile(draws, [0.025, 0.975])
    return Estimate(measure(failed, risk), float(low), float(high))
