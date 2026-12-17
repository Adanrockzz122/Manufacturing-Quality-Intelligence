"""Finding parts and reading whole results, against a real database: uv run pytest -m database"""

import json
import time
from typing import Any

import pytest
from fastapi.testclient import TestClient

from mqi.api import progress
from mqi.config import Settings
from mqi.data.columns import SIGNALS

pytestmark = pytest.mark.database


def get(client: TestClient, path: str, **query: Any) -> Any:
    response = client.get(f"/api{path}", params=query)
    assert response.status_code == 200, response.text
    return response.json()


def test_every_part_can_be_found(client: TestClient) -> None:
    page = get(client, "/all-parts")
    assert page["total"] == 400
    assert page["items"][0]["part_id"] == 1
    assert get(client, "/all-parts", number=12)["items"][0]["part_id"] == 12
    assert get(client, "/all-parts", number=4000)["total"] == 0
    assert get(client, "/all-parts", period=3)["total"] == 50


def test_results_show_only_when_asked_for(client: TestClient) -> None:
    assert {p["failed"] for p in get(client, "/all-parts", limit=200)["items"]} == {None}
    failed = get(client, "/all-parts", result="failed", limit=200)
    assert failed["total"] == 40
    assert all(p["failed"] for p in failed["items"])


def test_furthest_parts_come_first(client: TestClient) -> None:
    items = get(client, "/all-parts", sort="far", descending=True)["items"]
    counts = [p["far_signals"] for p in items]
    assert counts == sorted(counts, reverse=True)


def test_dates_include_their_whole_day(client: TestClient) -> None:
    first = get(client, "/all-parts")["items"][0]["tested_at"][:10]
    same = get(client, "/all-parts", start=first, end=first, limit=200)
    assert same["total"] > 0
    assert {p["tested_at"][:10] for p in same["items"]} == {first}


def test_drift_map_agrees_with_each_period(client: TestClient) -> None:
    table = get(client, "/drift-map")["signals"]
    assert [row["signal"] for row in table] == SIGNALS
    period = get(client, "/periods/4/shifts")["signals"]
    assert [row["shifted"][4] for row in table] == [bool(s["shifted"]) for s in period]
    assert [row["shift_index"][4] for row in table] == [s["shift_index"] for s in period]


def test_fingerprint_can_avoid_hindsight(client: TestClient) -> None:
    before = get(client, "/parts/400")
    whole = get(client, "/parts/400", usual="whole")
    assert (before["usual"], whole["usual"]) == ("before", "whole")
    assert before["fingerprint"] != whole["fingerprint"]
    first = get(client, "/parts/1")
    assert all(s["deviation"] is None for s in first["fingerprint"])


def test_whole_results(client: TestClient) -> None:
    quality = get(client, "/data-quality")
    assert (quality["parts"], quality["ok"]) == (400, True)
    assert sum(day["parts"] for day in quality["days"]) == 400
    groups = get(client, "/families")
    assert groups["twins"]["S005"] == ["S006"]
    assert get(client, "/about")["parts"] == 400


def test_dated_changes(client: TestClient) -> None:
    body = get(client, "/onsets")
    assert "S002" in [row["signal"] for row in body["signals"]], "the drifting signal"
    assert get(client, "/onsets/S002")["changes"] == next(
        row["changes"] for row in body["signals"] if row["signal"] == "S002"
    )
    assert get(client, "/onsets/S003")["changes"] == []
    events = get(client, "/events")
    assert events["states"]["states"] == 0
    for event in events["events"]:
        assert get(client, f"/events/{event['event']}") == event
    assert client.get("/api/events/999").status_code == 404
    monitor = get(client, "/failure-monitor")
    assert len(monitor["rates"]) > 100


def test_control_chart(client: TestClient) -> None:
    body = get(client, "/control-chart/S007", first=1, last=200, limits="textbook")
    assert body["reference_parts"] == sum(p["part_id"] <= 200 for p in body["points"])
    assert body["limit"] == 3
    over = {p["part_id"] for p in body["points"] if not p["lower"] <= p["point"] <= p["upper"]}
    assert over == {a["part_id"] for a in body["alarms"] if a["rule"] == "limit"}
    refused = client.get("/api/control-chart/S003")
    assert (refused.status_code, "does not vary" in refused.text) == (422, True)


def test_alarm_budget(client: TestClient) -> None:
    loose, strict = (get(client, "/alarm-budget", per_day=n) for n in (10, 0.1))
    assert loose["families"] == strict["families"] > 400
    for easy, hard in zip(loose["charts"], strict["charts"], strict=True):
        assert easy["limit"] < hard["limit"]
        assert easy["delays"][1]["parts"] < hard["delays"][1]["parts"]
    assert strict["budgeted"] < strict["three_spreads"]


def test_any_stretch_can_be_compared(client: TestClient) -> None:
    body = get(client, "/compare", first=351, last=400)
    assert body["shifted"] == get(client, "/drift")["shifts"][-1]["shifted"]
    assert (body["reference"]["parts"], body["now"]["parts"]) == (350, 50)
    assert (
        get(client, "/compare", first=351, last=400, reference="previous")["reference"][
            "first_part"
        ]
        == 301
    )
    same = get(
        client, "/compare", first=1, last=100, reference="range",
        reference_first=51, reference_last=150,
    )  # fmt: skip
    assert same["overlap"] is True
    assert same["expected"] is None
    assert client.get("/api/compare", params={"first": 1, "last": 60}).status_code == 422


def test_the_past_is_shown_as_it_stood(client: TestClient) -> None:
    moments = get(client, "/replay")
    assert [c["parts"] for c in moments] == [294, 400]
    early = get(client, "/replay/294", delay=0)
    assert early["so_far"]["parts"] == 294
    late = get(client, "/replay/294", delay=5)
    assert late["so_far"]["parts"] < 294
    assert late["results_until"] < late["date"]
    assert client.get("/api/replay/300").status_code == 404


def test_rules_need_more_history_than_this(client: TestClient) -> None:
    rule = {"distance": 2, "hold": 2, "families": 3}
    answer = client.post("/api/alerts", json=rule)
    assert answer.status_code == 422
    assert "420 parts are needed" in answer.json()["error"]["message"]


def test_the_ledger_keeps_what_failed(client: TestClient) -> None:
    claims = {c["id"]: c for c in get(client, "/ledger")["claims"]}
    assert claims["links-last"]["status"] == "failed"
    assert "0.506 (0.440 to 0.576)" in claims["links-last"]["result"]
    assert claims["later-skill"]["status"] == "unclear"
    assert claims["events"]["planned"] is None


def test_claims_can_be_challenged(client: TestClient) -> None:
    def ask(**body: Any) -> Any:
        return client.post("/api/challenge", json=body)

    real = ask(signal="S001", claim="differs").json()
    assert real["answers"][0]["question"] == "Could it be chance?"
    assert ask(signal="S003", claim="differs").status_code == 422
    assert ask(signal="S001", claim="shifted").status_code == 422
    assert ask(signal="S999", claim="differs").status_code == 404
    assert ask(signal="S002", claim="shifted", period=4).json()["answers"][0]["reading"] == "holds"


def test_planning_and_faults(client: TestClient) -> None:
    plan = get(client, "/power", auc=0.6)
    assert (plan["failures_needed"], plan["parts_needed"]) == (72, 1091)
    assert plan["holdout_chance"] < 0.8
    assert len(get(client, "/fault/S007")["values"]) == 800
    assert client.get("/api/fault/S003").status_code == 422
    whole = get(client, "/whole-process")
    assert whole["false_alarms"]["honest"] < whole["false_alarms"]["textbook"]
    assert len(get(client, "/league")["results"]) == 6 * 4 * 4 * 4


def test_results_can_be_worked_out_again(client: TestClient) -> None:

    assert client.post("/api/reproductions/holdout").status_code == 404
    assert client.post("/api/reproductions/events").status_code == 202
    for _ in range(240):
        row = next(r for r in get(client, "/reproductions") if r["name"] == "events")
        if row["state"] not in ("waiting", "running"):
            break
        time.sleep(1)
    assert row["state"] == "matches", row["detail"]


def test_capacity_for_every_scored_group(client: TestClient) -> None:
    curve = get(client, "/capacity/window_1")
    assert [point["inspected"] for point in curve] == list(range(1, len(curve) + 1))
    assert client.get("/api/capacity/nobody").status_code == 404


def test_not_ready_while_preparing(client: TestClient, run_settings: Settings) -> None:
    folder = run_settings.artifacts_dir
    assert get(client, "/progress")["done"] is True
    progress.write(folder, 3, 5, "Scoring and explaining parts")
    try:
        assert client.get("/api/ready").status_code == 503
        assert get(client, "/progress")["title"] == "Scoring and explaining parts"
        (folder / progress.FILE).write_text("{", encoding="utf-8")
        assert json.loads(client.get("/api/progress").text)["done"] is True
    finally:
        progress.finish(folder)
    assert client.get("/api/ready").status_code == 200
