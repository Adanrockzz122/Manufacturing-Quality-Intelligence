"""Dated changes: found where they were planted, and rarely where they were not."""

import numpy as np
import pandas as pd
import pytest

from mqi.analytics.events import (
    Dated,
    adjusted_rand,
    dated_changes,
    group_events,
    operating_states,
)
from mqi.analytics.failures import failure_monitor, watch
from mqi.analytics.onsets import changes_in_readings, find_changes, measuring_plans
from mqi.data.columns import SIGNALS
from mqi.data.synthetic import synthetic_parts


def wandering(n: int, memory: float, seed: int) -> np.ndarray:
    """Each value resembles the one before, but nothing changes for good."""
    rng = np.random.default_rng(seed)
    noise = rng.normal(size=n)
    values = np.zeros(n)
    for i in range(1, n):
        values[i] = memory * values[i - 1] + noise[i]
    return values


@pytest.mark.parametrize("memory", [0.0, 0.5])
def test_wandering_is_rarely_dated(memory: float) -> None:
    found = [bool(find_changes(wandering(800, memory, i), i, 99)) for i in range(60)]
    assert np.mean(found) <= 0.07


def test_a_planted_step_is_dated_within_its_range() -> None:
    hits = []
    for seed in range(30):
        values = np.random.default_rng(seed).normal(size=1000)
        values[600:] += 0.8
        [*found] = find_changes(values, seed, 99)
        hits.append(len(found) == 1 and found[0].low <= 600 <= found[0].high)
    assert np.mean(hits) >= 0.9


def test_drift_is_called_gradual() -> None:
    values = np.linspace(0, 4, 1000) + np.random.default_rng(0).normal(size=1000)
    assert all(change.gradual for change in find_changes(values, 0, 99)[:1])


def test_missing_values_do_not_move_the_date() -> None:
    values = np.random.default_rng(1).normal(size=1000)
    values[500:] += 3
    values[::3] = np.nan
    [change] = find_changes(values, 0, 99)
    assert abs(change.position - 500) <= 3
    assert change.after - change.before == pytest.approx(3, abs=0.5)


def test_constant_and_short_series_have_no_changes() -> None:
    assert find_changes(np.ones(500), 0) == []
    assert find_changes(np.arange(20.0), 0) == []


def test_a_new_measuring_plan_is_dated() -> None:
    parts = synthetic_parts(600, seed=1)[["part_id", "tested_at", *SIGNALS[6:9]]].copy()
    parts[SIGNALS[6:9]] = 1.0
    rng = np.random.default_rng(0)
    parts.loc[(np.arange(600) < 300) & (rng.random(600) < 0.7), ["S007", "S008"]] = np.nan
    [plan] = measuring_plans(parts, 0, SIGNALS[6:9], 99)
    assert plan.signals == ("S007", "S008")
    [change] = plan.changes
    assert abs(change.position - 300) <= 6
    assert change.before == pytest.approx(0.7, abs=0.08)
    assert change.after == 0


def test_changes_together_are_one_event_and_scattered_ones_are_none() -> None:
    rng = np.random.default_rng(0)
    scattered = [
        Dated(int(at), family, "readings", (f"S{family:03d}",))
        for family, at in enumerate(rng.integers(40, 1500, 120), start=1)
    ]
    assert group_events(scattered, 0) == []
    together = [Dated(700 + k % 9, 200 + k, "readings", (f"S{200 + k}",)) for k in range(25)]
    [event] = group_events(scattered + together, 0)
    assert 695 <= event["position"] <= 712
    assert set(event["readings"]) >= {f"S{200 + k}" for k in range(25)}


def test_one_family_cannot_make_an_event() -> None:
    same = [Dated(700, 1, "readings", (f"S{k:03d}",)) for k in range(1, 60)]
    others = [Dated(40 + 50 * k, 100 + k, "readings", (f"S{100 + k}",)) for k in range(25)]
    assert group_events(same + others, 0) == []


def test_gradual_changes_have_no_date_to_group_by() -> None:
    values = np.linspace(0, 6, 800) + np.random.default_rng(0).normal(size=800)
    readings = changes_in_readings(pd.DataFrame({"S001": values}), 0, ["S001"], 99)
    [first, *_] = readings["S001"]
    assert first.gradual
    kept = dated_changes(readings, [], [{"family": 1, "signals": ["S001"]}])
    assert len(kept) == sum(not c.gradual for c in readings["S001"])


def test_states_are_found_again_only_if_they_exist() -> None:
    rng = np.random.default_rng(0)
    parts = pd.DataFrame(rng.normal(size=(800, 40)), columns=SIGNALS[:40])
    parts["part_id"] = np.arange(1, 801)
    parts["tested_at"] = pd.date_range("2000-01-01", periods=800, freq="h")
    groups = [{"representative": s} for s in SIGNALS[:40]]
    assert operating_states(parts, groups, 0)["states"] == 0
    parts.loc[400:599, SIGNALS[:40]] += 2
    found = operating_states(parts, groups, 0)
    assert found["states"] == 2
    labels = [run["state"] for run in found["runs"]]
    assert (labels[0], labels[len(labels) * 5 // 8], labels[-1]) == (0, 1, 0)


def test_agreement_of_groupings() -> None:
    assert adjusted_rand(np.array([0, 0, 1, 1]), np.array([1, 1, 0, 0])) == 1
    rng = np.random.default_rng(0)
    assert abs(adjusted_rand(rng.integers(0, 3, 900), rng.integers(0, 3, 900))) < 0.02


def test_a_steady_failure_rate_rarely_rings() -> None:
    rng = np.random.default_rng(0)
    rung = [bool(watch(rng.random(700) < 0.08, 200, 0)[0]) for _ in range(40)]
    # About 500 watched parts, with one false alarm in 1,000 parts for each direction, and a
    # usual rate learned from only 200 parts.
    assert np.mean(rung) < 0.75


def test_a_higher_failure_rate_rings_after_it_began() -> None:
    parts = synthetic_parts(1000, seed=0)
    rng = np.random.default_rng(0)
    parts["failed"] = rng.random(1000) < np.where(np.arange(1000) < 500, 0.05, 0.3)
    found = failure_monitor(parts, 0)
    [change] = found["changes"]
    assert change["part_low"] <= 501 <= change["part_high"]
    ups = [a["part"] for a in found["alarms"] if a["direction"] == "up"]
    assert any(501 < part < 560 for part in ups)
