"""Tables from elsewhere: read, mapped, monitored and kept apart from SECOM."""

import time
from typing import Any

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from mqi.plant.anything import Mapping, TableError, apply_mapping, describe_columns, read_csv
from mqi.plant.simulated import simulated_line


def line() -> pd.DataFrame:
    table = simulated_line(1, parts=400, shared_event=200)
    return table.astype({"made": str})


def test_columns_are_described_for_the_person_who_maps_them() -> None:
    kinds = {c["name"]: c["kind"] for c in describe_columns(read_csv(line().to_csv(index=False)))}
    assert (kinds["made"], kinds["press"], kinds["pressure 1"]) == ("time", "text", "number")


def test_a_table_is_put_in_order_and_says_what_was_changed() -> None:
    table = line().iloc[::-1].reset_index(drop=True).astype(str)
    table.loc[3, "pressure 1"] = "broken"
    mapping = Mapping("made", ["pressure 1", "flow 1"], "result", "scrap", "part", ["press"])
    parts, notes = apply_mapping(table, mapping)
    assert parts["tested_at"].is_monotonic_increasing
    assert parts["part_id"].tolist() == list(range(1, 401))
    assert "were not in time order" in " ".join(notes)
    assert "1 readings were not numbers" in " ".join(notes)
    assert parts["failed"].sum() == (table["result"] == "scrap").sum()
    assert "trace:press" in parts


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"signals": ["nothing"]}, "no column called"),
        ({"failed_value": "broken"}, "No part has the result"),
        ({"signals": ["pressure 1", "pressure 1"]}, "named twice"),
    ],
)
def test_wrong_mappings_say_what_is_wrong(change: dict[str, Any], message: str) -> None:
    mapping = Mapping("made", ["pressure 1"], "result", "scrap")
    with pytest.raises(TableError, match=message):
        apply_mapping(line().astype(str), Mapping(**(vars(mapping) | change)))


def test_bad_tables_are_refused() -> None:
    with pytest.raises(TableError, match="two rows"):
        read_csv("a\n1\n")
    small = line().head(50).astype(str)
    with pytest.raises(TableError, match="needs 200"):
        apply_mapping(small, Mapping("made", ["pressure 1"]))
    broken = line().astype(str)
    broken.loc[7, "made"] = "yesterday"
    with pytest.raises(TableError, match="Row 9 has no usable time"):
        apply_mapping(broken, Mapping("made", ["pressure 1"]))


@pytest.mark.database
def test_a_table_is_kept_monitored_and_removed(client: TestClient) -> None:
    text = line().to_csv(index=False)
    preview = client.post("/api/datasets/preview", json={"csv": text}).json()
    assert preview["rows"] == 400
    signals = [c["name"] for c in preview["columns"] if c["kind"] == "number"]
    mapping = {
        "time": "made", "signals": signals, "result": "result", "failed_value": "scrap",
        "part": "part", "traces": ["press", "crew", "batch"],
    }  # fmt: skip
    made = client.post(
        "/api/datasets", json={"name": "Press line", "csv": text, "mapping": mapping}
    )
    assert made.status_code == 201, made.text
    table = made.json()["id"]
    # One monitor works through tables in turn, and earlier tests (the gym, the virtual
    # factory) may have queued theirs first.
    for _ in range(480):
        body = client.get(f"/api/datasets/{table}").json()
        if body["status"] in ("ready", "failed"):
            break
        time.sleep(1)
    assert body["status"] == "ready", body["detail"]
    result = body["result"]
    assert result["parts"] == 400
    assert [r["signal"] for r in result["rows"]] == signals
    assert result["in_common"][0]["value"] == "Press 2"
    series = client.get(f"/api/datasets/{table}/signals/pressure 1").json()
    assert len(series["points"]) == 400
    assert client.get(f"/api/datasets/{table}/signals/S001").status_code == 404
    lines = client.get("/api/fleet").json()["lines"]
    assert "Press line" in [line["name"] for line in lines]
    assert client.delete(f"/api/datasets/{table}").status_code == 204
    assert client.get(f"/api/datasets/{table}").status_code == 404


@pytest.mark.database
def test_a_live_table_grows_and_drops_repeats(client: TestClient) -> None:
    mapping = {"time": "time", "signals": ["a", "b"], "result": "result", "failed_value": "bad"}
    table = client.post("/api/datasets/live", json=mapping, params={"name": "Live"}).json()["id"]
    rows = [
        {"time": f"2031-01-01T00:{i:02d}:00Z", "name": f"p{i}", "values": {"a": i, "b": None}}
        for i in range(10)
    ]
    first = client.post(f"/api/datasets/{table}/parts", json=rows[5:]).json()
    second = client.post(f"/api/datasets/{table}/parts", json=rows[:6]).json()
    assert (first["accepted"], second["accepted"], second["repeated"]) == (5, 5, 1)
    assert second["late"] == 5
    state = client.get(f"/api/datasets/{table}").json()
    assert (state["parts"], state["late"], state["repeated"]) == (10, 5, 1)
    unknown = [{"time": "2031-01-02T00:00:00Z", "values": {"c": 1}}]
    assert client.post(f"/api/datasets/{table}/parts", json=unknown).status_code == 422


@pytest.mark.database
def test_plant_tools_refuse_nonsense(client: TestClient) -> None:
    plan = {
        "factors": [{"name": "Heat", "low": 2, "high": 1}, {"name": "Time", "low": 1, "high": 2}]
    }
    assert client.post("/api/experiments/plan", json=plan).status_code == 422
    ragged = {"readings": [[[1, 2], [3]]] * 5}
    assert client.post("/api/gauge-study", json=ragged).status_code == 422
    values = list(np.random.default_rng(0).normal(size=100))
    assert client.post("/api/capability", json={"values": values}).status_code == 422
    good = client.post("/api/capability", json={"values": values, "lower": -5, "upper": 5})
    assert good.json()["steady"] is True


def test_an_added_method_is_found_and_a_broken_one_is_skipped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from importlib.metadata import EntryPoint

    from mqi.analytics import detectors

    points = [
        EntryPoint("Median jump", "statistics:median", detectors.GROUP),
        EntryPoint("Broken", "no_such_module:score", detectors.GROUP),
    ]
    monkeypatch.setattr(detectors, "entry_points", lambda **_: points)
    found = detectors.installed()
    assert found["Median jump"][1] == "statistics"
    assert "Broken" not in found
    assert found["Stability index"][1] == "built in"


def test_an_examination_compares_with_the_method_in_use() -> None:
    from mqi.analytics import detectors, faults

    rng = np.random.default_rng(0)
    signals = {f"S{i:03d}": rng.normal(size=900) for i in range(1, 4)}
    exam = detectors.examine(lambda a, b: abs(float(np.median(b) - np.median(a))), signals, 0, 20)
    assert {a["detector"] for a in exam["false_alarms"]} == {"Stability index", "Examined"}
    assert faults.DETECTORS["Rank shift"] is not None, "the built-in methods are put back"
