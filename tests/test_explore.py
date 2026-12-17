"""Finding parts and reading whole results, against a real database: uv run pytest -m database"""

import json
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
