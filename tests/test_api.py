"""The API against a real database: uv run pytest -m database"""

import json
from collections.abc import Iterator
from typing import Any

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from mqi.api.app import create_app
from mqi.config import Settings
from mqi.data import synthetic
from mqi.data.columns import PART_ID, SIGNALS
from mqi.db.__main__ import migrate
from mqi.db.load import Inputs, load, read_inputs

pytestmark = pytest.mark.database

POLICY = {
    "parts": 1000,
    "failure_rate": 0.05,
    "inspected_share": 0.2,
    "inspection_cost": 2,
    "found_failure_cost": 10,
    "escaped_failure_cost": 110,
}


@pytest.fixture(scope="module")
def inputs(run_settings: Settings) -> Inputs:
    return read_inputs(run_settings)


@pytest.fixture(scope="module")
def client(database: Engine, run_settings: Settings, inputs: Inputs) -> Iterator[TestClient]:
    migrate(database)
    load(database, inputs)
    with TestClient(create_app(run_settings), base_url="http://localhost") as test_client:
        yield test_client


def get(client: TestClient, path: str, **query: Any) -> Any:
    response = client.get(f"/api{path}", params=query)
    assert response.status_code == 200, response.text
    return response.json()


def test_status(client: TestClient) -> None:
    assert get(client, "/health") == {"status": "ok"}
    assert get(client, "/ready") == {"status": "ready"}


def test_overview(client: TestClient) -> None:
    body = get(client, "/overview")
    assert (body["parts"], body["failures"], body["signals"]) == (400, 40, 590)
    assert "CC BY 4.0" in body["credit"]
    assert body["linked_signals"][0]["signal"] == synthetic.PREDICTIVE
    assert sum(week["parts"] for week in body["weeks"]) == 400
    assert [shift["period"] for shift in body["shifts"]] == list(range(1, 8))


def test_links_come_with_whether_they_lasted(client: TestClient) -> None:
    for path in ("/overview", "/signals"):
        check = get(client, path)["links_check"]
        assert check["held"] is False
        assert check["effect"] == {"value": 0.51, "low": 0.45, "high": 0.57}
    assert get(client, "/periods/0/shifts")["expected"] is None
    assert get(client, "/periods/3/shifts")["expected"] == {"value": 20, "low": 5, "high": 90}


def test_shifts_of_one_period_agree_with_the_count(client: TestClient) -> None:
    drift = get(client, "/drift")
    for shift in drift["shifts"]:
        body = get(client, f"/periods/{shift['period']}/shifts")
        assert [s["signal"] for s in body["signals"]] == SIGNALS
        shifted = [s for s in body["signals"] if s["shifted"]]
        assert len(shifted) == shift["shifted"]
        assert all(s["shift_index"] > body["threshold"] for s in shifted)
    first = get(client, "/periods/0/shifts")["signals"]
    second = get(client, "/periods/1/shifts")["signals"]
    for earlier, later in zip(first, second, strict=True):
        assert later["missing_before"] == pytest.approx(earlier["missing"])
    assert all(s["missing_before"] is None for s in first)
    assert all(s["shift_index"] is None and s["shifted"] is None for s in first)


def test_every_signal_fits_in_one_page(client: TestClient) -> None:
    body = get(client, "/signals", limit=590)
    assert len(body["items"]) == body["total"] == 590
    linked = {s["signal"] for s in body["items"] if s["linked"]}
    assert linked == {s["signal"] for s in get(client, "/signals", linked_only=True)["items"]}


def test_signals_can_be_searched_sorted_and_paged(client: TestClient) -> None:
    assert get(client, "/signals", sort="effect", limit=1)["items"][0]["signal"] == "S001"
    found = get(client, "/signals", search="s00")
    assert [item["signal"] for item in found["items"]] == [f"S00{i}" for i in range(1, 10)]
    assert get(client, "/signals", search="%")["total"] == 0
    first = get(client, "/signals", limit=200, sort="time_correlation")
    rest = [
        get(client, "/signals", limit=200, offset=o, sort="time_correlation") for o in (200, 400)
    ]
    names = [item["signal"] for page in (first, *rest) for item in page["items"]]
    assert sorted(names) == SIGNALS
    assert first["total"] == 590
    assert get(client, "/signals", linked_only=True)["total"] >= 1


def test_signal_detail(client: TestClient, inputs: Inputs) -> None:
    body = get(client, "/signals/S010")
    expected = inputs.parts.dropna(subset="S010")
    assert [item["value"] for item in body["measurements"]] == expected["S010"].tolist()
    assert len(body["periods"]) == 8
    assert body["passed_spread"] == pytest.approx(1, abs=0.25)


def test_queue_is_ranked_and_hides_results_until_asked(client: TestClient) -> None:
    body = get(client, "/parts")
    risks = [item["risk"] for item in body["items"]]
    assert risks == sorted(risks, reverse=True)
    assert [item["risk_rank"] for item in body["items"]] == list(range(1, 51))
    assert all(item["failed"] is None for item in body["items"])
    shown = get(client, "/parts", show_results=True)["items"]
    assert any(item["failed"] for item in shown)
    assert get(client, "/parts", min_risk=0.5)["total"] < body["total"]
    assert get(client, "/parts", scored_by="window_1")["items"][0]["scored_by"] == "window_1"


def test_part_detail(client: TestClient, inputs: Inputs) -> None:
    body = get(client, "/parts/400")
    assert body["score"]["scored_by"] == "holdout"
    assert [reason["position"] for reason in body["reasons"]] == list(range(1, 11))
    assert len(body["fingerprint"]) == 590
    row = inputs.parts.iloc[399]
    for item in body["fingerprint"]:
        assert item["value"] == (None if pd.isna(row[item["signal"]]) else row[item["signal"]])
    by_name = {item["signal"]: item["deviation"] for item in body["fingerprint"]}
    stat = inputs.tables["signal_summary"].set_index("signal").loc["S001"]
    usual = (row["S001"] - stat["passed_median"]) / stat["passed_spread"]
    assert by_name["S001"] == pytest.approx(usual)


def test_earliest_parts_have_no_score(client: TestClient) -> None:
    body = get(client, "/parts/1")
    assert body["score"] is None
    assert body["reasons"] == []


def test_model_and_capacity(client: TestClient) -> None:
    body = get(client, "/model")
    assert body["model"] == "logistic_regression"
    assert [h["scored_by"] for h in body["health"]] == ["window_1", "window_2", "holdout"]
    assert body["capacity"][-1]["inspected"] == body["health"][-1]["parts"]
    assert body["capacity"][-1]["actually_found"] == body["health"][-1]["failures"]
    assert body["drivers"][0]["signal"] == synthetic.PREDICTIVE
    assert [e["source"] for e in body["evidence"]] == ["validation", "later_windows", "holdout"]
    assert body["evidence"][2]["parts"] == body["health"][-1]["parts"] == len(body["capacity"])
    assert [r["model"] for r in body["holdout_results"] if r["chosen"]] == [body["model"]]
    assert sum(g["failures"] for g in body["calibration"]) == body["health"][-1]["failures"]


def test_scoring_matches_the_stored_scores(client: TestClient, inputs: Inputs) -> None:
    """Serving must not drift from training, so compare them part by part."""
    stored = inputs.scores[inputs.scores["scored_by"] == "holdout"].set_index(PART_ID)
    reasons = inputs.contributions.set_index(PART_ID)
    for part_id in stored.index[:10]:
        row = inputs.parts.set_index(PART_ID).loc[part_id, SIGNALS]
        given = {name: None if pd.isna(value) else float(value) for name, value in row.items()}
        response = client.post("/api/score", json={"signals": given})
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["risk"] == pytest.approx(stored.loc[part_id, "risk"])
        assert body["missing_signals"] == row.isna().sum()
        assert [r["signal"] for r in body["reasons"]] == reasons.loc[part_id, "signal"].tolist()
        total = np.array([r["contribution"] for r in body["reasons"]])
        np.testing.assert_allclose(total, reasons.loc[part_id, "contribution"].to_numpy())


def test_every_risk_comes_with_the_holdout_result(client: TestClient) -> None:
    bodies = [get(client, path) for path in ("/parts", "/parts/400", "/model")]
    bodies.append(client.post("/api/score", json={"signals": {"S001": 1.0}}).json())
    bodies.append(client.post("/api/simulate", json=POLICY).json())
    for body in bodies:
        assert body["caution"]["message"]
        assert body["caution"]["holdout_roc_auc"]["low"] <= 1


def test_simulation_and_scenarios(client: TestClient) -> None:
    body = client.post("/api/simulate", json=POLICY).json()
    assert body["simulated"] is True
    assert body["saving"]["low"] <= body["saving"]["value"] <= body["saving"]["high"]

    saved = client.post("/api/scenarios", json={"name": " Plan A ", "assumptions": POLICY})
    assert saved.status_code == 201
    assert saved.json()["name"] == "Plan A"
    assert [s["name"] for s in get(client, "/scenarios")] == ["Plan A"]
    again = client.post("/api/scenarios", json={"name": "Plan A", "assumptions": POLICY})
    assert again.status_code == 409
    path = f"/api/scenarios/{saved.json()['id']}"
    assert client.delete(path).status_code == 204
    assert client.delete(path).status_code == 404


@pytest.mark.parametrize(
    ("method", "path", "body", "status", "code", "mentions"),
    [
        ("GET", "/signals/S999", None, 404, "not_found", "S999"),
        ("GET", "/parts/export", None, 422, "invalid_request", "inspected"),
        ("GET", "/parts/export?inspected=5&scored_by=x", None, 404, "not_found", "x"),
        ("GET", "/periods/99/shifts", None, 404, "not_found", "99"),
        ("GET", "/signals/nonsense", None, 422, "invalid_request", "signal"),
        ("GET", "/signals?limit=1000", None, 422, "invalid_request", "limit"),
        ("GET", "/signals?sort=drop", None, 422, "invalid_request", "sort"),
        ("GET", "/parts/9999", None, 404, "not_found", "9999"),
        ("GET", "/parts?scored_by=nobody", None, 404, "not_found", "nobody"),
        ("GET", "/nowhere", None, 404, "not_found", "Not Found"),
        ("POST", "/score", {"signals": {}}, 422, "invalid_request", "signals"),
        ("POST", "/score", {"signals": {"S999": 1}}, 422, "invalid_request", "S999"),
        ("POST", "/score", {"signals": {"S001": "high"}}, 422, "invalid_request", "S001"),
        ("POST", "/simulate", {**POLICY, "inspection_cost": -1}, 422, "invalid_request", "cost"),
        ("POST", "/simulate", {"parts": 10}, 422, "invalid_request", "failure_rate"),
        ("POST", "/simulate", {**POLICY, "extra": 1}, 422, "invalid_request", "extra"),
    ],
)
def test_errors_share_one_shape(
    client: TestClient, method: str, path: str, body: Any, status: int, code: str, mentions: str
) -> None:
    response = client.request(method, f"/api{path}", json=body)
    assert response.status_code == status
    error = response.json()["error"]
    assert set(error) == {"code", "message", "details"}
    assert error["code"] == code
    assert mentions in json.dumps(error)


def test_unexpected_failure_hides_the_reason(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fail(*_args: object) -> None:
        raise RuntimeError("secret detail")

    monkeypatch.setattr("mqi.api.app.capacity_curve", fail)
    response = client.get("/api/model")
    assert response.status_code == 500
    assert "secret" not in response.text
    assert response.headers["X-Request-ID"] in response.text


def test_empty_database_is_explained(database: Engine, client: TestClient, inputs: Inputs) -> None:
    with database.begin() as connection:
        connection.execute(text("DELETE FROM model_run"))
    try:
        response = client.get("/api/ready")
        assert response.status_code == 503
        assert "python -m mqi.db" in response.json()["error"]["message"]
    finally:
        load(database, inputs)


def test_unreachable_database_is_explained(run_settings: Settings) -> None:
    nowhere = run_settings.model_copy(update={"db_port": 1})
    with TestClient(create_app(nowhere), base_url="http://localhost") as client:
        response = client.get("/api/overview")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "unavailable"


def test_export_holds_the_queue_with_its_credit_and_caution(client: TestClient) -> None:
    page = get(client, "/parts", limit=5, show_results=True)
    response = client.get("/api/parts/export", params={"inspected": 5})
    assert response.headers["content-type"].startswith("text/csv")
    assert "attachment" in response.headers["content-disposition"]
    credit, caution, header, *rows = response.text.splitlines()
    assert "CC BY 4.0" in credit
    assert "0.5 is chance" in caution
    assert header == "rank,part_id,tested_at,risk"
    assert [int(row.split(",")[1]) for row in rows] == [p["part_id"] for p in page["items"]]

    shown = client.get("/api/parts/export", params={"inspected": 5, "show_results": True})
    results = [row.rsplit(",", 1)[1] for row in shown.text.splitlines()[3:]]
    assert results == [str(p["failed"]).lower() for p in page["items"]]


def test_an_unvarying_signal_is_usual_and_not_unmeasured(client: TestClient) -> None:
    body = get(client, "/parts/1")
    constant = next(s for s in body["fingerprint"] if s["signal"] == synthetic.CONSTANT)
    assert constant["value"] == 100.0
    assert constant["deviation"] == 0.0
