"""Control charts, and limits that allow for neighbouring parts being alike.

Textbook limits assume independent readings with a bell shape. Both fail here, so the limits can
instead be set by resampling runs of neighbouring parts from the reference stretch, until a
process that never changes would ring about once in a chosen number of parts.
"""

from dataclasses import dataclass
from typing import Literal

import numpy as np
from scipy import stats

Kind = Literal["individuals", "ewma", "cusum"]
WEIGHT = 0.2
SLACK = 0.5
# Mean moving range of two normal values, in standard deviations.
D2 = 1.128
RUN = 14
TEXTBOOK = {"individuals": 3.0, "ewma": 2.86, "cusum": 4.77}
MIN_REFERENCE = 30


@dataclass(frozen=True)
class Chart:
    """Points are in the signal's own units, except for CUSUM, which counts spreads."""

    kind: Kind
    centre: float
    spread: float
    limit: float
    points: np.ndarray
    lower: np.ndarray
    upper: np.ndarray
    # CUSUM watches both directions at once. Its points are the larger of the two.
    alarms: list[tuple[int, str]]


def spread_of(values: np.ndarray) -> float:
    """Standard deviation from the moving range, which a slow drift does not inflate."""
    return float(np.abs(np.diff(values)).mean() / D2) if len(values) > 1 else 0.0


def statistic(z: np.ndarray, kind: Kind) -> np.ndarray:
    """What a chart compares with its limit, for standardised readings. Rows are sequences."""
    if kind == "individuals":
        return np.abs(z)
    if kind == "ewma":
        path = np.empty_like(z)
        level = np.zeros(z.shape[:-1])
        for i in range(z.shape[-1]):
            level = level + WEIGHT * (z[..., i] - level)
            path[..., i] = level
        steps = np.arange(1, z.shape[-1] + 1)
        size = np.sqrt(WEIGHT / (2 - WEIGHT) * (1 - (1 - WEIGHT) ** (2 * steps)))
        return np.asarray(np.abs(path) / size)
    high, low = np.zeros(z.shape[:-1]), np.zeros(z.shape[:-1])
    path = np.empty_like(z)
    for i in range(z.shape[-1]):
        high = np.maximum(0, high + z[..., i] - SLACK)
        low = np.maximum(0, low - z[..., i] - SLACK)
        path[..., i] = np.maximum(high, low)
    return path


def resampled_limit(z: np.ndarray, kind: Kind, quiet: int, seed: int) -> float:
    """The limit at which half of the unchanged sequences stay silent for the usual time.

    A chart that rings at random once in `quiet` parts stays silent that long with
    probability 1/e, so the limit is that quantile of each sequence's highest point.
    """
    rng = np.random.default_rng(seed)
    length = min(quiet, 2000)
    runs = int(np.ceil(length / RUN))
    starts = rng.integers(0, max(1, len(z) - RUN + 1), (300, runs))
    index = (starts[..., None] + np.arange(RUN)).reshape(300, -1)[:, :length]
    highest = statistic(z[np.minimum(index, len(z) - 1)], kind).max(axis=1)
    return float(np.quantile(highest, np.exp(-length / quiet)))


def control_chart(
    values: np.ndarray, reference: np.ndarray, kind: Kind, *, quiet: int | None, seed: int = 0
) -> Chart:
    """A chart of every value, with limits learned from the reference ones only.

    Without `quiet` the limits are the textbook ones.
    """
    learned = values[reference]
    if len(learned) < MIN_REFERENCE:
        raise ValueError(f"the reference needs at least {MIN_REFERENCE} readings")
    centre, spread = float(learned.mean()), spread_of(learned)
    if spread == 0:
        raise ValueError("the signal does not vary in the reference")
    z = (values - centre) / spread
    limit = TEXTBOOK[kind] if quiet is None else resampled_limit(z[reference], kind, quiet, seed)
    path = statistic(z, kind)
    if kind == "cusum":
        zero = np.zeros(len(values))
        over = np.flatnonzero(path > limit)
        return Chart(
            kind, centre, spread, limit, path, zero, zero + limit, [(int(i), "limit") for i in over]
        )
    if kind == "ewma":
        steps = np.arange(1, len(values) + 1)
        size = np.sqrt(WEIGHT / (2 - WEIGHT) * (1 - (1 - WEIGHT) ** (2 * steps)))
        points = np.empty(len(values))
        level = centre
        for i, value in enumerate(values):
            level += WEIGHT * (value - level)
            points[i] = level
        half = limit * spread * size
        alarms = [(int(i), "limit") for i in np.flatnonzero(path > limit)]
        return Chart(
            kind, centre, spread, limit, points, centre - half, centre + half, alarms
        )  # fmt: skip
    half = np.full(len(values), limit * spread)
    return Chart(
        kind, centre, spread, limit, values, centre - half, centre + half, run_rules(z, limit)
    )


RULES = {
    "limit": "One point beyond the limits",
    "near": "Two of three beyond two thirds of the way to a limit, on one side",
    "side": "Nine in a row on one side of the centre",
    "trend": "Six in a row rising or falling",
}


def run_rules(z: np.ndarray, limit: float) -> list[tuple[int, str]]:
    """Where each rule first applies. A point is reported once, for its strongest rule."""
    found: dict[int, str] = {}

    def add(index: int, rule: str) -> None:
        found.setdefault(index, rule)

    for over in np.flatnonzero(np.abs(z) > limit):
        add(int(over), "limit")
    side = np.sign(z)
    near = np.abs(z) > 2 * limit / 3
    same = rising = falling = 0
    for i in range(len(z)):
        if i >= 2:
            for sign in (-1, 1):
                if (near[i - 2 : i + 1] & (side[i - 2 : i + 1] == sign)).sum() >= 2 and near[i]:
                    add(i, "near")
        same = same + 1 if i and side[i] == side[i - 1] != 0 else 1
        if same == 9:
            add(i, "side")
        rising = rising + 1 if i and z[i] > z[i - 1] else 1
        falling = falling + 1 if i and z[i] < z[i - 1] else 1
        if 6 in (rising, falling):
            add(i, "trend")
    return sorted(found.items())


def normal_limit(kind: Kind, quiet: float) -> float:
    """The limit that gives one false alarm in `quiet` independent normal readings."""
    if kind == "individuals":
        return float(stats.norm.isf(0.5 / quiet))
    # Beyond this the bands above can no longer carry such rare alarms.
    low, high = 0.5, 6.0 if kind == "ewma" else 20.0
    for _ in range(40):
        middle = (low + high) / 2
        if run_length(kind, middle, 0.0) < quiet:
            low = middle
        else:
            high = middle
    return (low + high) / 2


def run_length(kind: Kind, limit: float, shift: float) -> float:
    """Average readings until an alarm, for independent normal readings moved by `shift`."""
    if kind == "individuals":
        return float(1 / (stats.norm.sf(limit - shift) + stats.norm.sf(limit + shift)))
    if kind == "ewma":
        # The chart moves between narrow bands, so its run length solves a linear system.
        bands = 101
        half = limit * np.sqrt(WEIGHT / (2 - WEIGHT))
        width = 2 * half / bands
        middle = -half + width * (np.arange(bands) + 0.5)
        target = (middle[None, :] - (1 - WEIGHT) * middle[:, None]) / WEIGHT - shift
        step = width / 2 / WEIGHT
        moves = stats.norm.cdf(target + step) - stats.norm.cdf(target - step)
        lengths = np.linalg.solve(np.eye(bands) - moves, np.ones(bands))
        return float(lengths[bands // 2])

    def one_sided(drift: float) -> float:
        # Siegmund's approximation.
        b = limit + 1.166
        if abs(drift) < 1e-9:
            return b**2
        return float((np.exp(-2 * drift * b) + 2 * drift * b - 1) / (2 * drift**2))

    return 1 / (1 / one_sided(shift - SLACK) + 1 / one_sided(-shift - SLACK))
