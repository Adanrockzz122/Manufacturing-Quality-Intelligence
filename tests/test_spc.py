"""Control charts, comparisons and alert rules: known answers, and honest false alarm rates."""

import numpy as np
import pytest

from mqi.analytics import spc
from mqi.analytics.alerts import LEARN, RUN, Rule, Timeline
from mqi.analytics.compare import compare, expected_shifts
from mqi.analytics.monitoring import shifted_signals
from mqi.analytics.replay import checkpoints, known_at
from mqi.data.columns import SIGNALS
from mqi.data.synthetic import synthetic_parts


def wandering(n: int, memory: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    noise, values = rng.normal(size=n), np.zeros(n)
    for i in range(1, n):
        values[i] = memory * values[i - 1] + noise[i]
    return values


@pytest.mark.parametrize(
    ("kind", "limit", "shift", "published"),
    [
        # Montgomery, Introduction to Statistical Quality Control: average run lengths.
        ("individuals", 3.0, 0.0, 370.4),
        ("individuals", 3.0, 1.0, 43.9),
        ("individuals", 3.0, 3.0, 2.0),
        ("cusum", 5.0, 0.0, 465.0),
        ("cusum", 5.0, 1.0, 10.4),
    ],
)
def test_run_lengths_match_published_ones(
    kind: spc.Kind, limit: float, shift: float, published: float
) -> None:
    assert spc.run_length(kind, limit, shift) == pytest.approx(published, rel=0.02)


def test_weighted_chart_matches_simulation() -> None:
    rng = np.random.default_rng(0)
    z = rng.normal(size=(2000, 400)) + 1
    over = spc.statistic(z, "ewma") > spc.TEXTBOOK["ewma"]
    simulated = (over.argmax(axis=1) + 1).mean()
    # The formula ignores that the first limits are narrower, so it is a little slower.
    assert spc.run_length("ewma", spc.TEXTBOOK["ewma"], 1) == pytest.approx(simulated, rel=0.15)


@pytest.mark.parametrize("kind", ["individuals", "ewma", "cusum"])
def test_limits_for_a_budget_give_that_run_length(kind: spc.Kind) -> None:
    limit = spc.normal_limit(kind, 1000)
    assert spc.run_length(kind, limit, 0) == pytest.approx(1000, rel=0.01)


@pytest.mark.parametrize("kind", ["individuals", "ewma", "cusum"])
def test_resampled_limits_do_not_cry_wolf_when_neighbours_are_alike(kind: spc.Kind) -> None:
    def starts(quiet: int | None, seed: int) -> int:
        chart = spc.control_chart(
            wandering(1200, 0.5, seed), np.arange(1200) < 400, kind, quiet=quiet, seed=seed
        )
        at = [i for i, rule in chart.alarms if rule == "limit" and i >= 400]
        return sum(i - 1 not in at for i in at)

    textbook = np.mean([starts(None, seed) for seed in range(15)])
    resampled = np.mean([starts(370, seed) for seed in range(15)])
    # 800 parts at one in 370 would be 2.2, if the reference told the whole truth.
    assert resampled < 7 < textbook


def test_run_rules_by_hand() -> None:
    calm = np.tile([0.5, -0.5], 10)
    assert spc.run_rules(calm, 3) == []
    assert spc.run_rules(np.append(calm, 3.5), 3) == [(20, "limit")]
    assert spc.run_rules(np.append(calm, [2.2, 0.1, 2.3]), 3) == [(22, "near")]
    assert spc.run_rules(np.append(calm, [0.4, 0.2] * 5), 3)[0] == (28, "side")
    assert spc.run_rules(np.array([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) - 0.3, 3) == [(5, "trend")]


def test_charts_refuse_what_they_cannot_judge() -> None:
    with pytest.raises(ValueError, match="at least 30"):
        spc.control_chart(np.arange(50.0), np.arange(50) < 10, "ewma", quiet=370)
    with pytest.raises(ValueError, match="does not vary"):
        spc.control_chart(np.ones(50), np.arange(50) < 40, "ewma", quiet=370)


def test_comparison_agrees_with_the_published_rule() -> None:
    parts = synthetic_parts(400, seed=4)
    values = parts[SIGNALS].to_numpy()
    table = compare(values, np.arange(300), np.arange(300, 400))
    expected = shifted_signals(parts[:300], parts[300:]).reindex(SIGNALS)
    np.testing.assert_allclose(table["index"], expected["index"])
    assert table["shifted"].tolist() == expected["shifted"].tolist()


def test_expected_shifts_are_close_to_what_scattered_parts_give() -> None:
    values = np.column_stack([wandering(800, 0.8, s) for s in range(60)])
    found = expected_shifts(values, np.arange(600), np.arange(600, 800), 0)
    assert found is not None
    assert 0 < found.value < 60
    assert found.low <= found.value <= found.high
    assert expected_shifts(values, np.arange(40), np.arange(40, 100), 0) is None


def test_nothing_later_reaches_a_checkpoint() -> None:
    parts = synthetic_parts(400, seed=5)
    changed = parts.copy()
    changed.loc[300:, SIGNALS] = 1e9
    changed.loc[300:, "failed"] = True
    assert known_at(parts, 300, 0) == known_at(changed, 300, 0)
    assert known_at(parts, 400, 0) != known_at(changed, 400, 0)


def test_checkpoints_end_with_everything() -> None:
    assert checkpoints(1567)[0] == 294
    assert checkpoints(1567)[-1] == 1567
    assert checkpoints(200) == [200]


def test_a_rule_finds_a_lasting_change_and_not_a_wandering_process() -> None:
    calm = np.random.default_rng(0).normal(size=(1400, 30))
    rule = Rule(distance=3, hold=2, families=5)
    assert Timeline(calm, 0).alerts(rule) == []
    moved = calm.copy()
    moved[1000:, :12] += 4
    timeline = Timeline(moved, 0)
    [alert, *_] = timeline.alerts(rule)
    assert 1000 <= alert["run"] * RUN <= 1000 + 3 * RUN
    assert set(alert["families"]) <= set(range(12))


def test_a_rule_on_measuring_ignores_the_values() -> None:
    values = np.random.default_rng(0).normal(size=(1400, 4))
    values[1000:, 0] = np.nan
    values[1000:, 1] += 50
    [alert] = Timeline(values, 0).alerts(Rule(5, 2, 1, "measuring"))
    assert alert["families"] == [0]


def test_a_rule_needs_enough_history() -> None:
    with pytest.raises(ValueError, match="parts are needed"):
        Timeline(np.zeros((LEARN * RUN, 2)), 0)


def test_later_parts_cannot_change_an_earlier_alert() -> None:
    values = np.random.default_rng(1).normal(size=(1400, 20))
    values[700:, :10] += 3
    later = values.copy()
    later[1000:] = 99.0
    rule = Rule(2, 2, 5)
    early = [a for a in Timeline(values, 0).alerts(rule) if a["run"] * RUN < 980]
    assert early == [a for a in Timeline(later, 0).alerts(rule) if a["run"] * RUN < 980]
    assert early
