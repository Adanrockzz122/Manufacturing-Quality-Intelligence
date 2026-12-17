import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from mqi.analytics import __main__ as command
from mqi.analytics.__main__ import build_tables
from mqi.analytics.health import calibration_groups
from mqi.analytics.monitoring import (
    replay,
    shifted_signals,
    shifts_by_period,
    signal_shifts,
    stability_index,
)
from mqi.analytics.queue import capacity_curve, inspection_queue
from mqi.analytics.simulate import Assumptions, simulate
from mqi.data import synthetic
from mqi.data.columns import FAILED
from mqi.data.convert import parts_path, write_table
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
    full = shifts_by_period(replay(parts, periods), periods)
    assert full.index.tolist() == [1, 2, 3]
    assert all(synthetic.DRIFTING in worst for worst in full["worst"])
    cut = shifts_by_period(replay(parts[periods < 3], periods[periods < 3]), periods[periods < 3])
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


def scored_like(parts: pd.DataFrame) -> pd.DataFrame:
    """Scores for the later parts, higher for failures."""
    later = parts.iloc[200:]
    rng = np.random.default_rng(0)
    risk = np.clip(0.05 + 0.2 * later["failed"] + rng.normal(scale=0.03, size=len(later)), 0, 1)
    return pd.DataFrame(
        {
            "part_id": later["part_id"],
            "scored_by": np.where(np.arange(len(later)) < 200, "window_1", "holdout"),
            "risk": risk,
        }
    ).reset_index(drop=True)


def test_every_table_is_complete(parts: pd.DataFrame) -> None:
    tables = build_tables(parts, scored_like(parts), seed=0)
    assert tables["weekly_failures"]["parts"].sum() == len(parts)
    assert tables["periods"]["parts"].sum() == len(parts)
    assert (tables["periods"]["start"] <= tables["periods"]["end"]).all()

    summary = tables["signal_summary"].set_index("signal")
    assert len(summary) == 590
    assert summary["effect"].idxmax() == synthetic.PREDICTIVE
    assert summary["time_correlation"].abs().idxmax() == synthetic.DRIFTING
    assert np.isnan(summary["effect"].to_dict()[synthetic.CONSTANT])

    spread = tables["signal_by_period"]
    assert len(spread) == 590 * 8
    known = spread.dropna()
    assert ((known["low"] <= known["median"]) & (known["median"] <= known["high"])).all()

    health = tables["model_health"]
    assert health["scored_by"].tolist() == ["window_1", "holdout"]
    assert (health["roc_auc_low"] <= health["roc_auc"]).all()
    assert (health["roc_auc"] <= health["roc_auc_high"]).all()
    assert len(tables["capacity"]) == 400


@pytest.fixture
def project(parts: pd.DataFrame, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("MQI_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("MQI_ARTIFACTS_DIR", str(tmp_path / "artifacts"))
    write_table(parts, parts_path(tmp_path / "data"))
    return tmp_path / "artifacts"


POLICY = [
    "simulate", "--parts", "1000", "--failure-rate", "0.05", "--inspect", "0.2",
    "--inspection-cost", "2", "--found-cost", "10", "--escaped-cost", "110",
]  # fmt: skip


def test_commands(project: Path, parts: pd.DataFrame, capsys: pytest.CaptureFixture[str]) -> None:
    assert command.main(["build"]) == 1
    assert "python -m mqi.explain" in capsys.readouterr().err

    write_table(scored_like(parts), project / "scores" / "scores.parquet")
    assert command.main(["build"]) == 0
    assert len(list((project / "analytics").glob("*.parquet"))) == 8
    capsys.readouterr()

    assert command.main(POLICY) == 0
    result = json.loads(capsys.readouterr().out)
    assert result["simulated"] is True
    assert result["recall"]["low"] <= result["recall"]["value"] <= result["recall"]["high"]
    assert command.main([*POLICY, "--inspect", "1.5"]) == 1
    assert "inspected_share" in capsys.readouterr().err


def test_costs_must_be_supplied() -> None:
    with pytest.raises(SystemExit):
        command.main(POLICY[:-2])


def test_signal_shifts_agree_with_the_counts() -> None:
    parts = synthetic_parts(400, seed=3)
    periods = time_blocks(len(parts))
    found = replay(parts, periods)
    counts = shifts_by_period(found, periods)
    each = signal_shifts(found)
    assert each.groupby("period")["shifted"].sum().to_dict() == counts["shifted"].to_dict()
    assert each.groupby("period").size().to_dict() == counts["compared"].to_dict()


def test_calibration_groups_run_from_low_to_high_risk() -> None:
    risk = np.repeat([0.5, 0.1, 0.3, 0.2, 0.4], 20)
    failed = np.tile(np.arange(20), 5) < risk * 20
    groups = calibration_groups(pd.DataFrame({"risk": risk, FAILED: failed}))
    assert groups["parts"].tolist() == [20] * 5
    assert groups["failures"].tolist() == [2, 4, 6, 8, 10]
    np.testing.assert_allclose(groups["predicted"], groups["rate"])
    assert ((groups["low"] < groups["rate"]) & (groups["rate"] < groups["high"])).all()


def test_calibration_groups_stay_equal_when_risks_tie() -> None:
    scored = pd.DataFrame({"risk": np.full(13, 0.1), FAILED: np.arange(13) == 0})
    assert sorted(calibration_groups(scored)["parts"]) == [2, 2, 3, 3, 3]


def test_imperfect_inspection_by_hand() -> None:
    policy = Assumptions(1000, 0.1, 0.2, 2, 10, 110, 0.5, 0.1, 20)
    result = simulate(policy, 0.4, 0.4, 0.4)
    # 40 failures inspected and 20 caught; 160 good parts inspected and 16 false alarms.
    assert result["saving"]["value"] == pytest.approx(20 * 100 - 200 * 2 - 16 * 20)
    assert simulate(policy, result["break_even_recall"], 0, 1)["saving"]["value"] == pytest.approx(
        0
    )


CASES = Path(__file__).parent / "simulator_cases.json"


def simulator_cases() -> list[dict[str, Any]]:
    """Results the interface's own arithmetic must match: frontend/src/features/simulator."""
    policies = [
        Assumptions(1000, 0.066, 0.2, 2, 10, 110),
        Assumptions(250_000, 0.01, 0.05, 12.5, 300, 4_000),
        Assumptions(1000, 0.05, 0.2, 10, 50, 60),
        Assumptions(1000, 0.05, 0.2, 0, 10, 110),
        Assumptions(1000, 0.05, 0.2, 3, 110, 10),
        Assumptions(500, 0, 1, 1, 1, 2),
        Assumptions(1000, 0.066, 0.2, 2, 10, 110, 0.7, 0.05, 20),
    ]
    return [simulate(policy, 0.3, 0.1, 0.5) for policy in policies]


def test_shared_simulator_cases_are_current() -> None:
    """If this fails on purpose, run: uv run python tests/test_analytics.py"""
    assert json.loads(CASES.read_text(encoding="utf-8")) == simulator_cases()


if __name__ == "__main__":
    CASES.write_text(json.dumps(simulator_cases(), indent=2) + "\n", encoding="utf-8", newline="\n")
