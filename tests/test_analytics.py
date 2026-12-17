import numpy as np
import pandas as pd
import pytest

from mqi.analytics.monitoring import shifted_signals, shifts_by_period, stability_index
from mqi.analytics.queue import capacity_curve, inspection_queue
from mqi.analytics.simulate import Assumptions, simulate
from mqi.data import synthetic
from mqi.data.periods import time_blocks
from mqi.data.synthetic import synthetic_parts


@pytest.fixture(scope="module")
def parts() -> pd.DataFrame:
    return synthetic_parts(600, seed=8)


def test_stability_index_is_calibrated_without_a_shift() -> None:
    rng = np.random.default_rng(0)
    p = [stability_index(rng.normal(size=300), rng.normal(size=150))[1] for _ in range(400)]
    assert np.mean(np.array(p) < 0.05) == pytest.approx(0.05, abs=0.035)


def test_stability_index_sees_shifts_and_new_gaps() -> None:
    rng = np.random.default_rng(0)
    before, after = rng.normal(size=300), rng.normal(size=150)
    assert stability_index(before, after + 1)[0] > 0.5
    gaps = np.where(rng.random(150) < 0.4, np.nan, after)
    assert stability_index(before, gaps)[1] < 1e-6
    assert stability_index(np.ones(50), np.ones(50)) == (0.0, 1.0)


def test_only_the_drifting_signal_is_reported(parts: pd.DataFrame) -> None:
    found = shifted_signals(parts[:300], parts[300:])
    assert found.index[found["shifted"]].tolist() == [synthetic.DRIFTING]


def test_timeline_replay_looks_only_backwards(parts: pd.DataFrame) -> None:
    periods = time_blocks(len(parts), 4)
    full = shifts_by_period(parts, periods)
    assert full.index.tolist() == [1, 2, 3]
    assert all(synthetic.DRIFTING in worst for worst in full["worst"])
    cut = shifts_by_period(parts[periods < 3], periods[periods < 3])
    pd.testing.assert_frame_equal(cut, full.loc[[1, 2]])


def test_queue_is_ranked_and_stable() -> None:
    queue = inspection_queue(pd.Series([0.1, 0.5, 0.1, 0.9], index=[1, 2, 3, 4]))
    assert queue.index.tolist() == [4, 2, 1, 3]
    assert queue["rank"].tolist() == [1, 2, 3, 4]


def test_capacity_curve() -> None:
    curve = capacity_curve(np.array([0.2, 0.6, 0.1, 0.1]), np.array([True, True, False, False]))
    assert curve["expected_found"].tolist() == pytest.approx([0.6, 0.8, 0.9, 1.0])
    assert curve["found_at_random"].tolist() == pytest.approx([0.25, 0.5, 0.75, 1.0])
    assert curve["actually_found"].tolist() == [1, 2, 2, 2]


EXAMPLE = Assumptions(
    parts=1000,
    failure_rate=0.05,
    inspected_share=0.2,
    inspection_cost=2,
    found_failure_cost=10,
    escaped_failure_cost=110,
)


def test_simulation_by_hand() -> None:
    """50 failures. Finding half saves 25 x 100 = 2500, less 200 inspections at 2 = 400."""
    result = simulate(EXAMPLE, 0.5, 0.4, 0.6)
    assert result["simulated"] is True
    assert result["assumptions"]["inspection_cost"] == 2
    assert result["saving"] == {"value": 2100, "low": 1600, "high": 2600}
    assert result["saving_with_random_inspection"] == 600
    assert result["break_even_recall"] == pytest.approx(0.08)


def test_simulation_extremes() -> None:
    free = Assumptions(1000, 0.05, 0.2, 0, 10, 110)
    assert simulate(free, 0.5, 0.4, 0.6)["break_even_recall"] == 0
    pointless = Assumptions(1000, 0.05, 0.2, 2, 110, 110)
    assert simulate(pointless, 0.5, 0.4, 0.6)["break_even_recall"] is None
    assert simulate(pointless, 0.5, 0.4, 0.6)["saving"]["value"] == -400
    nothing = Assumptions(0, 0, 0, 0, 0, 0)
    assert simulate(nothing, 0, 0, 0)["saving"]["value"] == 0
    worse_to_find = Assumptions(1000, 0.05, 0.2, 2, 210, 110)
    saving = simulate(worse_to_find, 0.5, 0.4, 0.6)["saving"]
    assert saving["low"] < saving["value"] < saving["high"] < 0


@pytest.mark.parametrize(
    ("field", "value"),
    [("inspection_cost", -1), ("failure_rate", 1.5), ("escaped_failure_cost", float("nan"))],
)
def test_impossible_assumptions_are_rejected(field: str, value: float) -> None:
    with pytest.raises(ValueError, match=field):
        Assumptions(**{**EXAMPLE.__dict__, field: value})


def test_recall_outside_its_interval_is_rejected() -> None:
    with pytest.raises(ValueError, match="interval"):
        simulate(EXAMPLE, 0.7, 0.4, 0.6)
