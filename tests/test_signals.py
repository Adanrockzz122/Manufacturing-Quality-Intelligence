import numpy as np
import pandas as pd
import pytest
from scipy import stats

from mqi.analytics.signals import (
    compare_outcomes,
    correlated_groups,
    drift,
    failure_rates,
    missingness,
    varying_signals,
    wilson_interval,
)
from mqi.data import synthetic
from mqi.data.columns import FAILED, SIGNALS
from mqi.data.periods import time_blocks
from mqi.data.synthetic import synthetic_parts


@pytest.fixture(scope="module")
def parts() -> pd.DataFrame:
    return synthetic_parts(400, seed=1)


def test_wilson_interval_matches_scipy() -> None:
    expected = stats.binomtest(7, 50).proportion_ci(method="wilson")
    assert wilson_interval(7, 50) == pytest.approx((expected.low, expected.high))
    assert wilson_interval(0, 10)[0] == 0
    assert wilson_interval(10, 10)[1] == pytest.approx(1)
    assert wilson_interval(0, 0) == (0, 1)


def test_failure_rates() -> None:
    frame = pd.DataFrame({FAILED: [True, False, False, False, True, True]})
    rates = failure_rates(frame, pd.Series(["a", "a", "a", "a", "b", "b"]))
    assert rates["rate"].to_dict() == {"a": 0.25, "b": 1.0}
    assert rates["failures"].tolist() == [1, 2]
    assert ((rates["low"] <= rates["rate"]) & (rates["rate"] <= rates["high"])).all()


def test_time_blocks_are_equal_and_ordered() -> None:
    blocks = time_blocks(10, 3)
    assert blocks.tolist() == sorted(blocks)
    assert np.bincount(blocks).tolist() == [4, 3, 3]


def test_comparison_without_blocks_is_the_rank_sum_test(parts: pd.DataFrame) -> None:
    ours = compare_outcomes(parts).loc[synthetic.PREDICTIVE]
    values, failed = parts[synthetic.PREDICTIVE], parts[FAILED]
    scipy = stats.mannwhitneyu(
        values[failed], values[~failed], method="asymptotic", use_continuity=False
    )
    assert ours["p"] == pytest.approx(scipy.pvalue)
    assert ours["effect"] == pytest.approx(scipy.statistic / (failed.sum() * (~failed).sum()))


def test_comparison_handles_ties_and_missing_values() -> None:
    rng = np.random.default_rng(0)
    frame = synthetic_parts(200)
    frame["S010"] = rng.integers(0, 3, size=200).astype(float)
    frame.loc[:30, "S010"] = np.nan
    present = frame.dropna(subset="S010")
    scipy = stats.mannwhitneyu(
        present.loc[present[FAILED], "S010"],
        present.loc[~present[FAILED], "S010"],
        method="asymptotic",
        use_continuity=False,
    )
    assert compare_outcomes(frame)["p"].to_dict()["S010"] == pytest.approx(scipy.pvalue)


def test_only_the_planted_signal_is_found(parts: pd.DataFrame) -> None:
    result = compare_outcomes(parts)
    assert result.index[0] == synthetic.PREDICTIVE
    assert (result["q"] < 0.05).sum() == 1


def test_pure_noise_yields_almost_nothing() -> None:
    """With random results, about one run in twenty may report something. Allow four of twenty."""
    noise = synthetic_parts(200)
    rng = np.random.default_rng(0)
    runs_with_finds = 0
    for _ in range(20):
        shuffled = noise.assign(failed=rng.permutation(noise[FAILED].to_numpy()))
        runs_with_finds += bool((compare_outcomes(shuffled)["q"] < 0.05).any())
    assert runs_with_finds <= 4


def test_time_blocks_remove_a_link_that_is_only_drift(parts: pd.DataFrame) -> None:
    """Failures early on, and a signal that only follows time: related in name only."""
    failed = np.zeros(len(parts), dtype=bool)
    failed[np.random.default_rng(0).choice(130, size=40, replace=False)] = True
    early = parts.assign(failed=failed)
    plain = compare_outcomes(early).loc[synthetic.DRIFTING]
    adjusted = compare_outcomes(early, time_blocks(len(early), 8)).loc[synthetic.DRIFTING]
    assert plain["q"] < 1e-6
    assert adjusted["p"] > 0.01


def test_blocks_keep_a_real_link(parts: pd.DataFrame) -> None:
    adjusted = compare_outcomes(parts, time_blocks(len(parts), 8))
    assert adjusted.index[0] == synthetic.PREDICTIVE
    assert adjusted["effect"].to_dict()[synthetic.PREDICTIVE] > 0.8


def test_comparison_without_failures_finds_nothing(parts: pd.DataFrame) -> None:
    result = compare_outcomes(parts.assign(failed=False))
    assert (result["effect"] == 0.5).all()
    assert (result["p"] == 1).all()


def test_drift_finds_the_drifting_signal(parts: pd.DataFrame) -> None:
    result = drift(parts)
    assert result.index[0] == synthetic.DRIFTING
    assert result["correlation"].to_dict()[synthetic.DRIFTING] > 0.95
    assert (result["q"] < 0.05).sum() <= 2


def test_missingness_is_tested_once_per_pattern(parts: pd.DataFrame) -> None:
    frame = parts.copy()
    frame[SIGNALS] = frame[SIGNALS].fillna(0.0)
    frame.loc[frame[FAILED], ["S020", "S021"]] = np.nan
    result = missingness(frame)
    assert len(result) == 1
    row = result.iloc[0]
    assert row["signals"] == ("S020", "S021")
    assert (row["rate_missing"], row["rate_present"]) == (1.0, 0.0)
    assert row["q"] < 1e-10


def test_correlated_groups(parts: pd.DataFrame) -> None:
    assert correlated_groups(parts) == [[synthetic.DUPLICATED, synthetic.DUPLICATE]]


def test_constant_signals_are_left_out(parts: pd.DataFrame) -> None:
    assert synthetic.CONSTANT not in varying_signals(parts)
