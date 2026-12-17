"""The robustness checks must stay quiet on noise and speak up on a real change."""

import numpy as np
import pandas as pd
import pytest

from mqi.analytics import robustness
from mqi.analytics.robustness import (
    Settings,
    links_replicate,
    shifts_against_runs,
    shifts_in_values_alone,
)
from mqi.analytics.signals import compare_outcomes
from mqi.data.columns import FAILED, SIGNALS
from mqi.data.periods import time_blocks
from mqi.data.synthetic import synthetic_parts

QUICK = Settings(permutations=200, redraws=60, resamples=200)


@pytest.fixture(scope="module")
def parts() -> pd.DataFrame:
    return synthetic_parts(1500, seed=4)


def test_links_that_do_not_exist_do_not_replicate(parts: pd.DataFrame) -> None:
    result = links_replicate(parts, QUICK)
    assert result["p"] > 0.05
    assert result["average_effect"] == pytest.approx(0.5, abs=0.05)
    assert result["average_effect_low"] < 0.5 < result["average_effect_high"]
    assert result["parts"] == 1500 - robustness.EXPLORED_PARTS


def test_a_planted_link_replicates(parts: pd.DataFrame) -> None:
    planted = parts.copy()
    for signal in robustness.EXPLORED_SIGNALS:
        planted.loc[planted[FAILED], signal] += 1.0
    result = links_replicate(planted, QUICK)
    assert result["p"] < 0.01
    assert all(effect > 0.6 for effect in result["effects"].values())


def test_effect_matches_the_published_measure(parts: pd.DataFrame) -> None:
    blocks = time_blocks(len(parts))
    published = compare_outcomes(parts, blocks)["effect"]
    ours = robustness._effects(parts, blocks, ["S001", "S022"])
    np.testing.assert_allclose(ours, published[["S001", "S022"]])


def wandering(seed: int) -> pd.DataFrame:
    """Signals that wander slowly, with no period special: neighbours are alike."""
    rng = np.random.default_rng(seed)
    table = synthetic_parts(800, seed=seed)
    level = np.repeat(rng.normal(size=(40, 60)), 20, axis=0)
    table[SIGNALS[:60]] = level + 0.5 * rng.normal(size=(800, 60))
    return table


def test_wandering_alone_is_not_news() -> None:
    """The ordinary test calls nearly every signal shifted here. This one should not."""
    rows = shifts_against_runs(wandering(1), 20, QUICK, signals=SIGNALS[:60])
    assert np.median([row["over_threshold"] for row in rows]) > 20
    assert np.median([row["p"] for row in rows]) > 0.05


def test_a_lasting_change_stands_out() -> None:
    table = synthetic_parts(800, seed=3)
    table.loc[700:, SIGNALS[20:50]] += 2.0
    last = shifts_against_runs(table, 20, QUICK, signals=SIGNALS[:60])[-1]
    assert last["p"] < 0.05
    assert last["signals_beyond_runs"] > 25


def test_measuring_less_often_is_not_a_change_in_values() -> None:
    table = synthetic_parts(800, seed=5)
    table.loc[table.index[700:][::2], SIGNALS[20:120]] = np.nan
    last = shifts_in_values_alone(table)[-1]
    assert last["shifted"] >= 100
    assert last["in_values_alone"] <= 3
