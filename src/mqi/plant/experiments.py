"""Plan a controlled trial: which settings to vary, in what order, and with what chance.

Monitoring shows what moved together. Only changing something on purpose shows what it does.
"""

import itertools
import string
from typing import Any, Literal

import numpy as np

Design = Literal["full", "half", "quarter", "screening", "response"]
MAX_RUNS = 256
# Generators of the usual fractions: the added factors as products of the first ones.
FRACTIONS: dict[tuple[int, str], tuple[str, ...]] = {
    (3, "half"): ("AB",),
    (4, "half"): ("ABC",),
    (5, "half"): ("ABCD",),
    (6, "half"): ("ABCDE",),
    (7, "half"): ("ABCDEF",),
    (5, "quarter"): ("AB", "AC"),
    (6, "quarter"): ("ABC", "BCD"),
    (7, "quarter"): ("ABCD", "ABDE"),
    (5, "screening"): ("AB", "AC"),
    (6, "screening"): ("AB", "AC", "BC"),
    (7, "screening"): ("AB", "AC", "BC", "ABC"),
}


def coded(factors: int, design: Design, centres: int) -> np.ndarray:
    """Runs in units where each factor goes from -1 to 1."""
    if not 2 <= factors <= 7:
        raise ValueError("choose between 2 and 7 factors")
    if design == "response":
        if factors > 5:
            raise ValueError("a response surface is planned here for up to 5 factors")
        corners = np.array(list(itertools.product((-1.0, 1.0), repeat=factors)))
        reach = len(corners) ** 0.25
        stars = np.vstack(
            [sign * reach * np.eye(factors)[i] for i in range(factors) for sign in (-1, 1)]
        )
        runs = np.vstack([corners, stars]) / reach
        return np.vstack([runs, np.zeros((max(centres, 3), factors))])
    if design == "full":
        runs = np.array(list(itertools.product((-1.0, 1.0), repeat=factors)))
    else:
        added = FRACTIONS.get((factors, design))
        if added is None:
            raise ValueError(f"there is no {design} design for {factors} factors")
        base = np.array(list(itertools.product((-1.0, 1.0), repeat=factors - len(added))))
        extra = [
            np.prod([base[:, string.ascii_uppercase.index(c)] for c in word], axis=0)
            for word in added
        ]
        runs = np.column_stack([base, *extra])
    return np.vstack([runs, np.zeros((centres, factors))]) if centres else runs


def resolution(factors: int, design: Design) -> int | None:
    """The shortest word that equals the average. None means nothing is mixed up."""
    added = FRACTIONS.get((factors, design))
    if design in ("full", "response") or added is None:
        return None
    first = factors - len(added)
    words = [set(word) ^ {string.ascii_uppercase[first + i]} for i, word in enumerate(added)]
    shortest = factors + 1
    for size in range(1, len(words) + 1):
        for chosen in itertools.combinations(words, size):
            product: set[str] = set()
            for word in chosen:
                product ^= word
            shortest = min(shortest, len(product))
    return shortest


def mixed_up(factors: int, design: Design) -> list[list[str]]:
    """Main effects and pairs that this design cannot tell apart."""
    runs = coded(factors, design, 0)
    if design == "response":
        return []
    letters = string.ascii_uppercase[:factors]
    terms = [(a,) for a in range(factors)] + list(itertools.combinations(range(factors), 2))
    groups: dict[bytes, list[str]] = {}
    for term in terms:
        column = np.prod(runs[:, list(term)], axis=1)
        groups.setdefault((column * column[0]).tobytes(), []).append(
            "".join(letters[i] for i in term)
        )
    return [g for g in groups.values() if len(g) > 1]


def chance_to_see(runs: np.ndarray, effect: float, repeats: int) -> float:
    """Probability that a change of `effect` spreads between low and high is found at 5%."""
    from scipy import stats

    table = np.vstack([runs] * repeats)
    model = np.column_stack([np.ones(len(table)), table])
    left = len(table) - model.shape[1]
    if left < 1:
        return 0.0
    error = float(np.sqrt(np.linalg.inv(model.T @ model)[1, 1]))
    limit = stats.t.ppf(0.975, left)
    distance = effect / 2 / error
    return float(stats.nct.sf(limit, left, distance) + stats.nct.cdf(-limit, left, distance))


def plan(
    factors: list[dict[str, Any]], design: Design, repeats: int, centres: int, blocks: int,
    effect: float, seed: int,
) -> dict[str, Any]:  # fmt: skip
    """A run sheet in random order within blocks, in real units."""
    runs = coded(len(factors), design, centres)
    total = len(runs) * repeats
    if total > MAX_RUNS:
        raise ValueError(f"that is {total} runs. Choose a smaller design, at most {MAX_RUNS}")
    if blocks > repeats:
        raise ValueError("use at most one block for each repeat, so that blocks stay balanced")
    rng = np.random.default_rng(seed)
    low = np.array([f["low"] for f in factors], dtype=float)
    high = np.array([f["high"] for f in factors], dtype=float)
    sheet = []
    for block, members in enumerate(np.array_split(np.arange(repeats), blocks), start=1):
        table = np.vstack([runs] * len(members))
        for row in rng.permutation(len(table)):
            settings = low + (table[row] + 1) / 2 * (high - low)
            sheet.append({"block": block, "settings": [float(f"{s:.6g}") for s in settings]})
    return {
        "runs": [{"run": i, **row} for i, row in enumerate(sheet, start=1)],
        "resolution": resolution(len(factors), design),
        "mixed_up": mixed_up(len(factors), design),
        "chance": chance_to_see(runs, effect, repeats),
    }


def effects(settings: np.ndarray, response: np.ndarray, names: list[str]) -> list[dict[str, Any]]:
    """What each setting did, from low to high, with a 95% interval. Pairs only if there is room."""
    from scipy import stats

    low, high = settings.min(axis=0), settings.max(axis=0)
    if (high == low).any():
        raise ValueError("every setting must have been varied")
    x = 2 * (settings - low) / (high - low) - 1
    model = np.column_stack([np.ones(len(x)), x])
    left = len(x) - model.shape[1]
    if left < 2:
        raise ValueError("there are too few runs to judge the noise. Repeat some")
    solved, *_ = np.linalg.lstsq(model, response, rcond=None)
    noise = ((response - model @ solved) ** 2).sum() / left
    errors = np.sqrt(np.diag(np.linalg.pinv(model.T @ model)) * noise)
    reach = stats.t.ppf(0.975, left)
    return [
        {
            "name": name,
            "effect": float(2 * solved[i]),
            "low": float(2 * (solved[i] - reach * errors[i])),
            "high": float(2 * (solved[i] + reach * errors[i])),
        }
        for i, name in enumerate(names, start=1)
    ]
