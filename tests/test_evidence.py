"""The sceptic, the planner, planted faults and whole-process limits: known answers."""

import json
from pathlib import Path

import numpy as np
import pytest

from mqi.analytics import faults, multivariate
from mqi.analytics.lesson import lesson
from mqi.analytics.power import chance_to_confirm, failures_needed
from mqi.analytics.sceptic import Sceptic
from mqi.data.columns import SIGNALS
from mqi.data.synthetic import CONSTANT, DRIFTING, DUPLICATED, PREDICTIVE, synthetic_parts
from mqi.start import reproduce

NAMES = SIGNALS[:40]


@pytest.fixture(scope="module")
def sceptic() -> Sceptic:
    return Sceptic(synthetic_parts(1200, seed=3), NAMES, 0)


def test_a_real_difference_survives(sceptic: Sceptic) -> None:
    found = sceptic.differs_in_failures(PREDICTIVE)
    assert found.survived
    assert "not proof of a cause" in found.verdict


def test_noise_does_not(sceptic: Sceptic) -> None:
    survived = [sceptic.differs_in_failures(s).survived for s in NAMES[6:26]]
    assert not any(survived)


def test_every_question_is_asked_after_a_failure(sceptic: Sceptic) -> None:
    found = sceptic.differs_in_failures(NAMES[10])
    assert len(found.answers) == 6
    assert found.verdict.startswith("It does not stand.")


def test_a_link_through_the_calendar_is_recognised() -> None:
    parts = synthetic_parts(1200, seed=3)
    order = np.arange(1200)
    parts["failed"] = np.random.default_rng(0).random(1200) < np.linspace(0.02, 0.2, 1200)
    parts["S010"] = order + np.random.default_rng(1).normal(scale=5, size=1200)
    found = Sceptic(parts, NAMES, 0).differs_in_failures("S010")
    readings = {a.question: a.reading for a in found.answers}
    assert readings["Could it be chance?"] == "holds"
    assert readings["Is it only the calendar?"] == "fails"
    assert not found.survived


def test_repeats_are_named(sceptic: Sceptic) -> None:
    last = sceptic.differs_in_failures(DUPLICATED).answers[-1]
    assert "S006" in last.answer


def test_shifts_are_challenged(sceptic: Sceptic) -> None:
    assert sceptic.shifted(DRIFTING, 4).survived
    assert not sceptic.shifted(NAMES[10], 4).survived
    latest = sceptic.shifted(DRIFTING, 7)
    assert latest.verdict.startswith("It cannot be settled")


def test_impossible_claims_are_refused(sceptic: Sceptic) -> None:
    with pytest.raises(ValueError, match="never changes"):
        sceptic.differs_in_failures(CONSTANT)
    with pytest.raises(ValueError, match="after the first"):
        sceptic.shifted(DRIFTING, 0)


def test_power_matches_simulation() -> None:
    """Scores of failed parts moved so that the AUC is 0.65, tested as the planner assumes."""
    rng = np.random.default_rng(0)
    failures, passed, move = 40, 400, 0.545
    confirmed = 0
    for _ in range(2000):
        bad, good = rng.normal(move, size=failures), rng.normal(size=passed)
        auc = (np.searchsorted(np.sort(good), bad).sum()) / (failures * passed)
        none = np.sqrt((failures + passed + 1) / (12 * failures * passed))
        confirmed += auc - 1.96 * none > 0.5
    planned = chance_to_confirm(0.65, failures, failures / (failures + passed))
    assert planned == pytest.approx(confirmed / 2000, abs=0.04)


def test_weaker_effects_and_alike_parts_need_more() -> None:
    assert failures_needed(0.6) == 72
    assert failures_needed(0.55) > 3 * failures_needed(0.6)
    assert failures_needed(0.6, effect=2) == pytest.approx(144, abs=2)
    with pytest.raises(ValueError, match="between"):
        failures_needed(0.5)


def test_textbook_limits_cry_wolf_and_these_do_not() -> None:
    values = np.random.default_rng(0).normal(size=(392, 200))
    found = multivariate.check_on_unseen(values, 0, rounds=4)
    assert found["textbook"] > 0.5
    assert found["honest"] < 0.03


def test_contributions_add_up_and_point_at_the_odd_family() -> None:
    rng = np.random.default_rng(0)
    values = rng.normal(size=(300, 20))
    learned = multivariate.learn(values)
    odd = np.zeros((1, 20))
    odd[0, 7] = 6
    shares = learned.contributions(odd)
    assert shares.sum() == pytest.approx(learned.distance(odd)[0])
    assert shares.argmax() == 7


def test_a_broken_relationship_is_seen_where_single_signals_are_normal() -> None:
    rng = np.random.default_rng(0)
    base = rng.normal(size=400)
    values = rng.normal(size=(400, 10))
    values[:, 0], values[:, 1] = base, base + rng.normal(scale=0.1, size=400)
    learned = multivariate.learn(values)
    limit = multivariate.limit_from(multivariate.left_out_distances(values))
    odd = np.zeros((1, 10))
    odd[0, :2] = 1.5, -1.5
    assert learned.distance(odd)[0] > limit


@pytest.mark.parametrize("fault", ["step", "slope", "noise", "stuck"])
def test_larger_faults_are_found_more_often(fault: str) -> None:
    signals = {f"S{i:03d}": np.random.default_rng(i).normal(size=900) for i in range(1, 6)}
    table = faults.league(signals, 0, trials=40, calm=100)
    rates = [r["rate"] for r in table["false_alarms"]]
    assert max(rates) < 0.12
    best = [
        max(r["found"] for r in table["results"] if (r["fault"], r["size"]) == (fault, size))
        for size in faults.SIZES[fault]
    ]
    assert best[-1] > 0.8
    assert best[0] < best[-1]


def test_one_planted_fault_is_found_where_it_was_planted() -> None:
    values = np.random.default_rng(0).normal(size=900)
    found = faults.try_fault(values, "step", 2, 400, 800, 0)
    assert abs(found["found_at"] - 400) < 10
    nothing = faults.try_fault(values, "step", 0, 400, 800, 1)
    assert nothing["found_at"] is None or nothing["p"] <= 0.05


def test_the_lesson_shows_false_finds_disappearing() -> None:
    finds = []
    for seed in range(3):
        found = lesson(seed)
        naive, tries, calendar, later = found["searching"]
        finds.append((naive["found"], tries["found"], calendar["found"]))
        assert abs(later["after"] - 0.5) < 0.15
        assert found["choosing"]["outside"] > 0.8 > found["choosing"]["inside"]
        assert found["peeking"]["scores"][0] == max(found["peeking"]["scores"])
    assert all(first > 30 and first > second >= last for first, second, last in finds)
    assert sum(last for *_, last in finds) <= 2


def test_records_are_compared_in_shape_and_number() -> None:
    assert reproduce.same({"a": [1.0, None]}, {"a": [1.0 + 1e-12, None]})
    assert not reproduce.same({"a": 1.0}, {"a": 1.001})
    assert not reproduce.same({"a": 1.0}, {"b": 1.0})
    assert not reproduce.same([1], [1, 2])


def test_reproducing_says_what_it_cannot_do(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("MQI_DATA_DIR", str(tmp_path))
    assert reproduce.main(["holdout"]) == 2
    assert "holdout" not in capsys.readouterr().out
    assert reproduce.main(["events"]) == 2
    assert "could not be done" in capsys.readouterr().out


def test_published_comparison_kept_its_false_alarm_rate() -> None:
    path = Path(__file__).resolve().parent.parent / "docs" / "results" / "league.json"
    record = json.loads(path.read_text(encoding="utf-8"))
    for row in record["false_alarms"]:
        assert row["low"] <= record["rate"] + 0.01
