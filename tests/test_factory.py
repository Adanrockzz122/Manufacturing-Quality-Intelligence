"""The virtual factory, the gym, the experiment loop and the sealed register."""

from typing import Any

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.exc import DBAPIError

from mqi.factory import gym, loop, registry
from mqi.factory.process import SIGNALS, Fault, affected, run


def _rate(parts: pd.DataFrame, start: int, end: int) -> float:
    return float((parts["result"].iloc[start:end] == "fail").mean())


def test_a_process_without_faults_has_no_truth_to_find() -> None:
    parts, truth = run(1)
    assert truth["synthetic"]
    assert truth["faults"] == []
    assert len(parts) == 1500
    assert set(SIGNALS) <= set(parts)


def test_a_real_fault_raises_failures_and_a_sensor_fault_does_not() -> None:
    heater, _ = run(2, faults=(Fault("heater", 750, 1.5),))
    sensor, truth = run(2, faults=(Fault("sensor", 750, 1.5),))
    plain, _ = run(2)
    assert _rate(heater, 750, 1500) > _rate(plain, 750, 1500) + 0.05
    assert _rate(sensor, 750, 1500) == _rate(plain, 750, 1500)  # same draws, nothing real moved
    moved = affected(Fault("sensor", 750))
    assert (sensor[moved].iloc[750:].mean() - plain[moved].iloc[750:].mean()).min() > 2
    assert truth["faults"][0]["real"] is False


def test_the_gym_finds_a_planted_shift_and_rarely_an_absent_one() -> None:
    parts, _ = run(3, faults=(Fault("batch", 900),))
    found = gym.compare(parts, affected(Fault("batch", 900))[0], 900, seed=0)
    assert found["low"] > 0
    quiet, _ = run(4)
    alarms = [
        not (r["low"] <= 0 <= r["high"])
        for r in (
            gym.compare(quiet, s, at, seed=at)
            for s in SIGNALS[:6] + SIGNALS[18:24]
            for at in (400, 800, 1200)
        )
    ]
    assert np.mean(alarms) <= 0.15


def test_the_gym_scores_honesty_as_well_as_the_answer() -> None:
    _, truth = run(5, faults=(Fault("wear", 1000),))
    right = {
        "kind": "wear",
        "start": 1010,
        "signals": affected(Fault("wear", 0)),
        "confidence": 0.9,
    }
    wrong_and_sure = {"kind": "heater", "start": 1000, "signals": ["V01"], "confidence": 0.95}
    wrong_and_unsure = {**wrong_and_sure, "confidence": 0.3}
    a, b, c = (gym.score(truth, x, []) for x in (right, wrong_and_sure, wrong_and_unsure))
    assert a["points"] > c["points"] > b["points"]
    assert b["false_conclusions"] == ["V01"]


def test_gym_tests_are_refused_outside_the_record() -> None:
    parts, _ = gym.new_round(6)
    with pytest.raises(ValueError, match="Choose a part"):
        gym.compare(parts, "V01", 10, seed=0)
    with pytest.raises(ValueError, match="at least 20"):
        gym.failure_rate(parts, 100, 110)


def test_the_loop_settles_and_finds_the_true_effects() -> None:
    names, seed = ["A", "B", "C"], 7
    runs: list[dict[str, Any]] = []
    result = loop.step(names, runs, precision=0.75)
    for n in range(40):
        if result["settled"]:
            break
        settings = result["proposals"][0]["settings"]
        assert all(v in (-1.0, 0.0, 1.0) for v in settings)  # only the user's own limits
        runs.append({"settings": settings, "response": loop.respond(seed, settings, n)})
        result = loop.step(names, runs, precision=0.75)
    assert result["settled"]
    true = 2 * loop.truth(seed, 3)[1:4]
    held = [e["low"] <= t <= e["high"] for e, t in zip(result["effects"], true, strict=True)]
    assert sum(held) >= 2


def test_a_sealed_chain_shows_where_it_was_changed() -> None:
    chain: list[dict[str, Any]] = []
    previous = ""
    for n in range(3):
        sealed: dict[str, Any] = {"statement": f"forecast {n}", "probability": 0.5}
        digest = registry.seal(previous, sealed)
        chain.append({"previous": previous, "sealed": sealed, "hash": digest})
        previous = digest
    assert registry.intact(chain) is None
    chain[1]["sealed"]["probability"] = 0.9
    assert registry.intact(chain) == 1


def test_evidence_grows_only_for_forecasts_better_than_the_baseline() -> None:
    rng = np.random.default_rng(0)
    truth = rng.random(200) < 0.3
    good = registry.evidence([(0.8 if t else 0.1, 0.3, bool(t)) for t in truth])
    same = registry.evidence([(0.3, 0.3, bool(t)) for t in truth])
    assert good[-1] > registry.ACT
    assert same[-1] == pytest.approx(1)
    assert registry.verdict(same[-1]) == "Evidence so far: not enough to act."


@pytest.mark.database
def test_a_gym_round_keeps_its_budget_and_its_secret(client: TestClient) -> None:
    made = client.post("/api/gym/rounds")
    assert made.status_code == 201
    game = made.json()
    assert game["synthetic"] is True
    assert "kind" not in str(game)  # the truth is not sent
    path = f"/api/gym/rounds/{game['id']}"
    for _ in range(gym.BUDGET):
        spent = client.post(f"{path}/tests", json={"test": "failure_rate", "start": 0, "end": 300})
        assert spent.status_code == 200
    refused = client.post(f"{path}/tests", json={"test": "failure_rate", "start": 0, "end": 300})
    assert refused.status_code == 409
    assert client.get(f"{path}/answer").status_code == 404
    given = {"kind": "wear", "start": 900, "signals": ["V07"], "confidence": 0.4}
    scored = client.post(f"{path}/answer", json=given)
    assert scored.status_code == 200
    assert scored.json()["truth"]["synthetic"] is True
    assert client.post(f"{path}/answer", json=given).status_code == 409


@pytest.mark.database
def test_forecasts_are_sealed_and_settled_once(client: TestClient) -> None:
    body = {
        "about": "Virtual factory 1", "statement": "Failures pass 10% in the next 200 parts",
        "probability": 0.7, "baseline": 0.2, "settles_by": "part 1500",
    }  # fmt: skip
    first = client.post("/api/forecasts", json=body).json()
    second = client.post("/api/forecasts", json=body | {"probability": 0.6}).json()
    assert second["previous"] == first["hash"]
    settled = client.post(f"/api/forecasts/{first['id']}/outcome", json={"happened": True})
    assert settled.status_code == 201
    register = settled.json()
    assert register["intact"] is True
    assert register["evidence"] == pytest.approx(0.7 / 0.2)
    again = client.post(f"/api/forecasts/{first['id']}/outcome", json={"happened": False})
    assert again.status_code == 409


@pytest.mark.database
def test_the_database_refuses_to_change_a_sealed_forecast(
    client: TestClient, database: Engine
) -> None:
    client.post(
        "/api/forecasts",
        json={
            "about": "a",
            "statement": "b",
            "probability": 0.5,
            "baseline": 0.5,
            "settles_by": "c",
        },
    )
    with pytest.raises(DBAPIError, match="sealed forecast"), database.begin() as connection:
        connection.execute(text("UPDATE forecast SET by = 'someone else'"))


def test_the_loop_refuses_runs_that_do_not_fit() -> None:
    from mqi.api.factory import LoopRequest

    with pytest.raises(ValueError, match="greater than or equal to -1"):
        LoopRequest(names=["A", "B"], runs=[{"settings": [-2, 1], "response": 1}], precision=1)  # type: ignore[list-item]
