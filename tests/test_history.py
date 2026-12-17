"""Baselines without hindsight, kinds of shift, and families of signals."""

import numpy as np
import pandas as pd
import pytest

from mqi.analytics.families import cluster_signals, families, rank_correlation, twins
from mqi.analytics.history import likeness, part_summary, shift_kinds, usual_before
from mqi.data.columns import SIGNALS
from mqi.data.periods import time_blocks
from mqi.data.synthetic import CONSTANT, DRIFTING, DUPLICATE, DUPLICATED, synthetic_parts

NAMES = SIGNALS[:8]


@pytest.fixture(scope="module")
def parts() -> pd.DataFrame:
    return synthetic_parts(800, seed=3)


def test_usual_level_ignores_everything_later(parts: pd.DataFrame) -> None:
    changed = parts.copy()
    later = time_blocks(len(parts)) >= 4
    changed.loc[later, NAMES] = 1e6
    before, after = usual_before(parts, NAMES), usual_before(changed, NAMES)
    early = before["period"] <= 4
    pd.testing.assert_frame_equal(before[early], after[early])
    assert not before[~early].equals(after[~early])


def test_first_period_has_no_usual_level(parts: pd.DataFrame) -> None:
    usual = usual_before(parts, NAMES)
    assert usual.loc[usual["period"] == 0, ["usual_level", "usual_spread"]].isna().all().all()
    summary = part_summary(parts, usual)
    assert summary["far_signals"].isna().sum() == (time_blocks(len(parts)) == 0).sum()


def test_far_signals_are_counted(parts: pd.DataFrame) -> None:
    changed = parts.copy()
    changed.loc[799, ["S001", "S007"]] = 1e6
    counts = part_summary(changed, usual_before(changed, ["S001", "S007"]))["far_signals"]
    assert counts.iloc[799] == 2


def test_kinds_of_shift_are_told_apart(parts: pd.DataFrame) -> None:
    changed = parts[[*NAMES, "part_id", "tested_at", "failed"]].copy()
    last = time_blocks(len(parts)) == 7
    changed.loc[last, "S007"] += 5
    rng = np.random.default_rng(0)
    changed.loc[last & (rng.random(len(parts)) < 0.5), "S008"] = np.nan
    kinds = shift_kinds(changed, NAMES).set_index(["signal", "period"])
    assert kinds.loc[("S007", 7), "readings_shifted"]
    assert not kinds.loc[("S007", 7), "measuring_changed"]
    assert kinds.loc[("S008", 7), "measuring_changed"]
    assert not kinds.loc[("S008", 7), "readings_shifted"]


def test_families_hold_repeats_and_not_strangers(parts: pd.DataFrame) -> None:
    found = families(parts, 0, NAMES)
    assert found[0]["signals"] == [DUPLICATED, DUPLICATE]
    assert found[0]["stability"] == 1
    members = [s for f in found for s in f["signals"]]
    assert sorted(members) == [s for s in NAMES if s != CONSTANT]
    assert twins(parts, NAMES) == {DUPLICATED: [DUPLICATE], DUPLICATE: [DUPLICATED]}


def test_drifting_together_is_not_moving_together() -> None:
    rng = np.random.default_rng(0)
    trend = np.linspace(0, 20, 800)
    values = pd.DataFrame({"a": trend + rng.normal(size=800), "b": trend + rng.normal(size=800)})
    assert rank_correlation(values)[0, 1] > 0.9
    assert rank_correlation(values, time_blocks(800))[0, 1] < 0.5


def test_one_signal_is_one_family() -> None:
    assert cluster_signals(np.ones((1, 1)), 0.8).tolist() == [0]


def test_likeness_separates_trend_from_memory(parts: pd.DataFrame) -> None:
    found = {
        signal: (plain, without) for signal, plain, without in likeness(parts, NAMES).to_numpy()
    }
    assert found[DRIFTING][0] > 0.9
    assert abs(found[DRIFTING][1]) < 0.2
    assert abs(found["S007"][0]) < 0.15
    assert CONSTANT not in found
