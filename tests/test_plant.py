"""Plant tools against published examples, and against data with known answers."""

import numpy as np
import pandas as pd
import pytest

from mqi.plant import capability, experiments, fleet, gauge, trace

# The gauge study in the AIAG Measurement Systems Analysis manual: three operators, three
# repeats, ten parts. Its analysis of variance is published with it.
A = """.29 -.56 1.34 .47 -.80 .02 .59 -.31 2.26 -1.36
.41 -.68 1.17 .50 -.92 -.11 .75 -.20 1.99 -1.25
.64 -.58 1.27 .64 -.84 -.21 .66 -.17 2.01 -1.31"""
B = """.08 -.47 1.19 .01 -.56 -.20 .47 -.63 1.80 -1.68
.25 -1.22 .94 1.03 -1.20 .22 .55 .08 2.12 -1.62
.07 -.68 1.34 .20 -1.28 .06 .83 -.34 2.19 -1.50"""
C = """.04 -1.38 .88 .14 -1.46 -.29 .02 -.46 1.77 -1.49
-.11 -1.13 1.09 .20 -1.07 -.67 .01 -.56 1.45 -1.77
-.15 -.96 .67 .11 -1.45 -.49 .21 -.49 1.87 -2.16"""


@pytest.fixture(scope="module")
def manual() -> np.ndarray:
    tables = [[list(map(float, row.split())) for row in t.splitlines()] for t in (A, B, C)]
    return np.array(tables).transpose(2, 0, 1)


def test_gauge_study_matches_the_published_one(manual: np.ndarray) -> None:
    found = gauge.anova(manual)
    assert found["ms_part"] == pytest.approx(9.81799, abs=1e-4)
    assert found["ms_operator"] == pytest.approx(1.58363, abs=1e-4)
    assert found["ms_interaction"] == pytest.approx(0.01994, abs=1e-4)
    assert found["ms_error"] == pytest.approx(0.04598, abs=1e-4)
    assert found["repeatability"] == pytest.approx(0.03997, abs=1e-4)
    assert found["operator"] == pytest.approx(0.05146, abs=1e-4)
    assert found["part"] == pytest.approx(1.08645, abs=1e-4)


def test_gauge_shares_and_groups(manual: np.ndarray) -> None:
    found = gauge.study(manual)
    shares = {s["source"]: s for s in found["shares"]}
    assert shares["gauge"]["share"] == pytest.approx(0.2786, abs=1e-3)
    assert shares["gauge"]["low"] < shares["gauge"]["share"] < shares["gauge"]["high"]
    assert found["groups"] == 4


@pytest.mark.parametrize(
    "readings", [np.zeros((3, 2, 2)), np.zeros((6, 3, 3)), np.full((6, 3, 3), np.nan)]
)
def test_impossible_studies_are_refused(readings: np.ndarray) -> None:
    with pytest.raises(ValueError, match=r"needs|same"):
        gauge.study(readings)


def test_capability_of_a_steady_process() -> None:
    values = np.random.default_rng(0).normal(10, 1, 600)
    found = capability.capability(values, 6, 14)
    assert found["steady"]
    assert found["index"] == pytest.approx(4 / 3, abs=0.15)
    assert found["low"] < 4 / 3 < found["high"]
    assert found["bell_shaped"]


def test_capability_is_refused_while_the_level_moves() -> None:
    values = np.random.default_rng(0).normal(10, 1, 600)
    values[300:] += 2
    found = capability.capability(values, 0, 20)
    assert found["index"] is None
    assert "changed once" in found["reasons"][0]


def test_a_skewed_signal_is_judged_by_its_own_shape() -> None:
    values = np.random.default_rng(0).gamma(2, 1, 600)
    found = capability.capability(values, -20, 12)
    assert not found["bell_shaped"]
    if found["steady"]:
        naive = (12 - values.mean()) / (3 * values.std())
        assert found["index"] < naive


def test_limits_must_come_from_the_user() -> None:
    values = np.random.default_rng(0).normal(size=100)
    with pytest.raises(ValueError, match="come from you"):
        capability.capability(values, None, None)
    with pytest.raises(ValueError, match="below"):
        capability.capability(values, 3, 1)


@pytest.mark.parametrize(
    ("factors", "design", "runs", "resolution"),
    # Box, Hunter and Hunter, Statistics for Experimenters: two-level fractional designs.
    [
        (3, "half", 4, 3),
        (4, "half", 8, 4),
        (5, "half", 16, 5),
        (6, "half", 32, 6),
        (7, "half", 64, 7),
        (5, "quarter", 8, 3),
        (6, "quarter", 16, 4),
        (7, "quarter", 32, 4),
        (6, "screening", 8, 3),
        (7, "screening", 8, 3),
    ],
)
def test_designs_match_the_published_table(
    factors: int, design: experiments.Design, runs: int, resolution: int
) -> None:
    table = experiments.coded(factors, design, 0)
    assert len(table) == runs
    assert experiments.resolution(factors, design) == resolution
    # Every pair of factors is balanced, so no effect leaks into another.
    np.testing.assert_allclose(table.T @ table, runs * np.eye(factors), atol=1e-9)


def test_what_is_mixed_up_is_said() -> None:
    assert ["C", "AB"] in experiments.mixed_up(3, "half")
    assert experiments.mixed_up(5, "half") == []
    assert experiments.mixed_up(3, "full") == []


def test_chance_to_see_matches_simulation() -> None:
    runs = experiments.coded(3, "full", 0)
    rng = np.random.default_rng(0)
    table = np.vstack([runs, runs])
    seen = 0
    for _ in range(1000):
        response = 0.75 * table[:, 0] + rng.normal(size=16)
        first = experiments.effects(table, response, ["A", "B", "C"])[0]
        seen += first["low"] > 0 or first["high"] < 0
    assert experiments.chance_to_see(runs, 1.5, 2) == pytest.approx(seen / 1000, abs=0.04)


def test_a_run_sheet_is_shuffled_balanced_and_within_limits() -> None:
    factors = [{"name": "Heat", "low": 180, "high": 220}, {"name": "Time", "low": 5, "high": 9}]
    found = experiments.plan(factors, "full", 4, 1, 2, 1.0, 0)
    assert len(found["runs"]) == 20
    for block in (1, 2):
        settings = np.array([r["settings"] for r in found["runs"] if r["block"] == block])
        assert settings.mean(axis=0).tolist() == [200, 7]
        assert settings.min() >= 5
        assert settings.max() <= 220
    again = experiments.plan(factors, "full", 4, 1, 2, 1.0, 1)
    assert again["runs"] != found["runs"]


def test_a_response_surface_never_leaves_the_limits() -> None:
    table = experiments.coded(3, "response", 3)
    assert np.abs(table).max() == pytest.approx(1)
    assert len(table) == 8 + 6 + 3


def test_a_shared_machine_is_found_and_the_calendar_is_not() -> None:
    rng = np.random.default_rng(0)
    n = 1600
    order = np.arange(n)
    machine = rng.choice(["M1", "M2", "M3"], n)
    # A batch per month, while failures grow rarer: batch and failure share only the calendar.
    batch = np.array([f"B{i}" for i in order // 200])
    chance = np.where(order < 800, 0.12, 0.03) + np.where(machine == "M2", 0.12, 0)
    failed = rng.random(n) < chance
    rows = trace.in_common(failed, pd.DataFrame({"machine": machine, "batch": batch}))
    assert (rows[0]["trace"], rows[0]["value"]) == ("machine", "M2")
    assert rows[0]["q"] < 0.001
    assert rows[0]["odds"] > 2
    assert all(r["q"] > 0.05 for r in rows if r["trace"] == "batch")


def test_traceability_without_a_link_finds_nothing() -> None:
    rng = np.random.default_rng(1)
    table = pd.DataFrame({f"t{i}": rng.integers(0, 5, 1000) for i in range(6)})
    rows = trace.in_common(rng.random(1000) < 0.08, table)
    assert len(rows) == 30
    assert all(r["q"] > 0.05 for r in rows)


def test_small_lines_borrow_and_large_ones_do_not() -> None:
    failures, parts = np.array([0, 60, 45, 130]), np.array([10, 1000, 1000, 2000])
    found = fleet.shrunken_rates(failures, parts)
    assert found["rates"][0] > 0.02
    assert abs(found["rates"][3] - 0.065) < 0.005
    assert found["own_weight"][0] < found["own_weight"][3]
    for low, rate, high in zip(found["low"], found["rates"], found["high"], strict=True):
        assert low < rate < high


def test_events_on_several_lines_are_one_shared_event() -> None:
    found = fleet.shared_events(
        {
            "one": [{"date": "2030-03-01T00:00"}],
            "two": [{"date": "2030-03-02T00:00"}, {"date": "2030-05-01T00:00"}],
        }
    )
    assert [(e["shared"], len(e["lines"])) for e in found] == [(True, 2), (False, 1)]


def test_private_counts_hide_one_part_and_keep_the_rate() -> None:
    rng = np.random.default_rng(0)
    draws = [fleet.private_summary(60, 1000, 1.0, rng) for _ in range(4000)]
    rates = [d["rate"] for d in draws]
    assert np.mean(rates) == pytest.approx(0.06, abs=0.001)
    near = np.abs([d["failures"] - 60 for d in draws]) < draws[0]["noise"]
    assert near.mean() == pytest.approx(0.95, abs=0.02)
    # With one part more, no outcome becomes more than e times as likely.
    other = [fleet.private_summary(61, 1001, 1.0, rng)["failures"] for _ in range(4000)]
    for cut in (58, 60, 62):
        first = np.mean([d["failures"] > cut for d in draws])
        second = np.mean(np.array(other) > cut)
        assert second / first < np.e * 1.1
    with pytest.raises(ValueError, match="positive"):
        fleet.private_summary(1, 10, 0, rng)
