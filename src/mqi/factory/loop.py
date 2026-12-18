"""A guided experiment loop on a simulated process. It proposes; a person decides every run.

The model is linear in coded settings (-1 low, +1 high) with every pair of factors, and has a
normal prior with known noise, so that what is believed can be worked out exactly. A trial is
worth what it would shrink the uncertainty of the main effects. Only the corners and the centre
of the user's own limits are ever proposed.
"""

import itertools
from typing import Any

import numpy as np

NOISE = 1.0
PRIOR = 2.0  # Prior spread of every effect, in units of the response.


def terms(settings: np.ndarray) -> np.ndarray:
    """Intercept, main effects and pairwise interactions, for coded settings."""
    rows = np.atleast_2d(settings)
    pairs = [rows[:, i] * rows[:, j] for i, j in itertools.combinations(range(rows.shape[1]), 2)]
    return np.column_stack([np.ones(len(rows)), rows, *pairs])


def truth(seed: int, factors: int) -> np.ndarray:
    """Hidden effects: some factors matter, some do not, and one pair interacts."""
    rng = np.random.default_rng(seed)
    mains = rng.normal(scale=1.2, size=factors) * (rng.random(factors) < 0.6)
    pairs = np.zeros(factors * (factors - 1) // 2)
    pairs[int(rng.integers(len(pairs)))] = rng.normal(scale=0.8)
    return np.concatenate([[10.0], mains, pairs])


def respond(seed: int, settings: list[float], run_number: int) -> float:
    """What the simulated process gives at these settings, with noise."""
    effects = truth(seed, len(settings))
    noise = np.random.default_rng([seed, run_number]).normal(scale=NOISE)
    return float((terms(np.array(settings)) @ effects)[0] + noise)


def believe(
    settings: np.ndarray, responses: np.ndarray, factors: int
) -> tuple[np.ndarray, np.ndarray]:
    """Posterior mean and covariance of the effects."""
    width = 1 + factors + factors * (factors - 1) // 2
    precision = np.eye(width) / PRIOR**2
    precision[0, 0] = 1e-6  # The intercept is not shrunk.
    mean = np.zeros(width)
    if len(responses):
        design = terms(settings)
        precision = precision + design.T @ design / NOISE**2
        mean = np.linalg.solve(precision, design.T @ responses / NOISE**2)
    return mean, np.linalg.inv(precision)


def candidates(factors: int) -> np.ndarray:
    corners = np.array(list(itertools.product([-1.0, 1.0], repeat=factors)))
    return np.vstack([corners, np.zeros(factors)])


def worth(covariance: np.ndarray, trial: np.ndarray, factors: int) -> float:
    """How much one more run here would shrink the summed variance of the main effects."""
    x = terms(trial)[0]
    shared = covariance @ x
    after = covariance - np.outer(shared, shared) / (NOISE**2 + x @ shared)
    mains = slice(1, 1 + factors)
    return float(np.trace(covariance[mains, mains]) - np.trace(after[mains, mains]))


def step(names: list[str], runs: list[dict[str, Any]], precision: float) -> dict[str, Any]:
    """What is believed now, three trials worth running next, and whether to stop."""
    k = len(names)
    settings = np.array([r["settings"] for r in runs], dtype=float).reshape(-1, k)
    responses = np.array([r["response"] for r in runs], dtype=float)
    mean, covariance = believe(settings, responses, k)
    spread = np.sqrt(np.diag(covariance))
    effects: list[dict[str, Any]] = []
    for i, name in enumerate(names):
        low = float(2 * (mean[1 + i] - 1.96 * spread[1 + i]))
        high = float(2 * (mean[1 + i] + 1.96 * spread[1 + i]))
        effects.append(
            {
                "name": name,
                "effect": float(2 * mean[1 + i]),  # from low to high
                "low": low,
                "high": high,
                # Settled once its sign is known, or it is known to be smaller than matters.
                "settled": low > 0 or high < 0 or high - low < 2 * precision,
            }
        )
    pool = candidates(k)
    ranked = sorted(pool, key=lambda trial: -worth(covariance, trial, k))[:3]
    return {
        "synthetic": True,
        "runs": len(runs),
        "effects": effects,
        "settled": all(e["settled"] for e in effects),
        "proposals": [
            {"settings": trial.tolist(), "worth": worth(covariance, trial, k)} for trial in ranked
        ],
    }
