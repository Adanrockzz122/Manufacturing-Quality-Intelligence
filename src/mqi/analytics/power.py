"""How much data would settle a question, for parts that are ranked by some score."""

import math

from scipy import stats

Z_95 = float(stats.norm.ppf(0.975))


def auc_error(auc: float, failures: float, passed: float) -> float:
    """Standard error of an AUC, after Hanley and McNeil (1982)."""
    q1, q2 = auc / (2 - auc), 2 * auc**2 / (1 + auc)
    variance = (auc * (1 - auc) + (failures - 1) * (q1 - auc**2) + (passed - 1) * (q2 - auc**2)) / (
        failures * passed
    )
    return math.sqrt(max(variance, 0))


def chance_to_confirm(auc: float, failures: int, rate: float, effect: float = 1) -> float:
    """Probability that the 95% interval around the AUC ends up above 0.5.

    `effect` is the design effect: 2 means that alike neighbours halve what the parts are worth.
    """
    worth = failures / effect
    passed = worth * (1 - rate) / rate
    if worth < 2 or auc <= 0.5:
        return 0.025
    none = math.sqrt((worth + passed + 1) / (12 * worth * passed))
    distance = (auc - 0.5 - Z_95 * none) / auc_error(auc, worth, passed)
    return float(stats.norm.cdf(distance))


def failures_needed(auc: float, rate: float = 0.066, power: float = 0.8, effect: float = 1) -> int:
    """The fewest failures that confirm an AUC above 0.5 with the wanted probability."""
    if not 0.5 < auc < 1:
        raise ValueError("the AUC must lie between 0.5 and 1")
    low, high = 2, 4
    while chance_to_confirm(auc, high, rate, effect) < power:
        low, high = high, high * 2
        if high > 10**8:
            raise ValueError("no realistic number of parts would be enough")
    while high - low > 1:
        middle = (low + high) // 2
        if chance_to_confirm(auc, middle, rate, effect) < power:
            low = middle
        else:
            high = middle
    return high
