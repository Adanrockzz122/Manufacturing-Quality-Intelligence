"""Notes, cases, reports, comparisons and sign-in: uv run pytest -m database"""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from mqi.api import people
from mqi.api.app import create_app
from mqi.config import Settings
from mqi.db.load import Inputs, load

pytestmark = pytest.mark.database
NOTE = {"title": "Looked at", "about": "signal:S060", "content": {"kind": "note", "text": "Fine"}}


def write(client: TestClient, body: dict[str, Any], status: int = 201) -> Any:
    answer = client.post("/api/records", json=body)
    assert answer.status_code == status, answer.text
    return answer.json()


def change(client: TestClient, row: dict[str, Any], status: int = 200, **new: Any) -> Any:
    body = {k: row[k] for k in ("title", "about", "status", "content", "version")} | new
    answer = client.put(f"/api/records/{row['id']}", json=body)
    assert answer.status_code == status, answer.text
    return answer.json()


def test_a_note_is_kept_changed_and_removed_with_its_history(client: TestClient) -> None:
    row = write(client, NOTE)
    found = client.get("/api/records", params={"about": "signal:S060"}).json()
    assert [r["id"] for r in found] == [row["id"]]
    newer = change(client, row, title="Looked at twice")
    assert newer["version"] == 2
    change(client, row, status=409, title="From an old page")
    assert client.delete(f"/api/records/{row['id']}").status_code == 204
    assert client.get(f"/api/records/{row['id']}").status_code == 404
    past = client.get(f"/api/records/{row['id']}/history").json()
    assert [h["action"] for h in past] == ["removed", "changed", "created"]
    assert past[-1]["title"] == "Looked at"


def test_history_cannot_be_altered_even_in_the_database(
    client: TestClient, database: Engine
) -> None:
    write(client, NOTE)
    for statement in (
        "UPDATE history SET action = 'x'",
        "DELETE FROM history",
        "TRUNCATE history",
    ):
        with pytest.raises(DBAPIError, match="cannot be altered"), database.begin() as connection:
            connection.execute(text(statement))


def test_what_people_wrote_survives_a_load(
    client: TestClient, database: Engine, inputs: Inputs
) -> None:
    row = write(client, NOTE)
    load(database, inputs)
    assert client.get(f"/api/records/{row['id']}").json()["content"]["text"] == "Fine"


@pytest.mark.parametrize(
    "body",
    [
        NOTE | {"about": "signal:S060; drop"},
        NOTE | {"title": ""},
        NOTE | {"content": {"kind": "note", "text": "a\u0000b"}},
        NOTE | {"content": {"kind": "edition"}},
        NOTE | {"extra": 1},
        {"title": "x", "content": {"kind": "workspace", "views": [
            {"title": "x", "address": "https://evil.example"}]}},
        {"title": "x", "content": {"kind": "workspace", "views": [
            {"title": "x", "address": "//evil.example"}]}},
        {"title": "x", "content": {"kind": "stretch", "first": 1, "last": 20}},
    ],
)  # fmt: skip
def test_bad_records_are_refused(client: TestClient, body: dict[str, Any]) -> None:
    write(client, body, 422)


def test_a_case_needs_a_decision_before_it_closes(client: TestClient) -> None:
    case = {
        "kind": "case",
        "question": "Why did S002 move?",
        "explanations": [{"text": "Drift", "against": "A sudden step", "standing": "open"}],
        "signature": ["S002", "S005", "S006"],
    }
    row = write(client, {"title": "S002", "content": case})
    body = {k: row[k] for k in ("title", "about", "content", "version")}
    refused = client.put(f"/api/records/{row['id']}", json=body | {"status": "closed"})
    assert refused.status_code == 422
    body["content"] = row["content"] | {"decision": "Recalibrated"}
    closed = client.put(f"/api/records/{row['id']}", json=body | {"status": "closed"})
    assert closed.json()["status"] == "closed"


def test_an_edition_is_fixed_and_says_what_changed(client: TestClient) -> None:
    wanted = {"period": 3, "sections": ["failures", "shifts", "events", "notes", "limits"]}
    first = client.post("/api/editions", json=wanted).json()
    write(client, NOTE | {"title": "New since then"})
    second = client.post("/api/editions", json=wanted).json()
    assert any("New since then" in line for line in second["content"]["changed"])
    body = {k: first[k] for k in ("title", "about", "status", "version")}
    changed = client.put(f"/api/records/{first['id']}", json=body | {"content": NOTE["content"]})
    assert changed.status_code == 409
    table = next(s for s in second["content"]["sections"] if s["key"] == "failures")["table"]
    assert len(table["rows"]) == 4
    assert client.post("/api/editions", json=wanted | {"period": 99}).status_code == 404


def test_parts_are_compared_with_parts_and_with_their_period(client: TestClient) -> None:
    pair = client.get("/api/pairs/10", params={"second": 11}).json()
    back = client.get("/api/pairs/11", params={"second": 10}).json()
    assert pair["apart"] == back["apart"]
    for one, other in zip(pair["signals"], back["signals"], strict=True):
        if one["difference"] is not None:
            assert one["difference"] == pytest.approx(-other["difference"])
    assert "passed parts" in client.get("/api/pairs/10").json()["against"]
    assert client.get("/api/pairs/10", params={"second": 4000}).status_code == 404


def test_neighbours_are_near_in_time_and_hide_results(client: TestClient) -> None:
    body = client.get("/api/parts/200/neighbours", params={"days": 3}).json()
    distances = [n["distance"] for n in body["nearest"]]
    assert distances == sorted(distances)
    assert len(distances) == 5
    assert {n["failed"] for n in body["nearest"]} == {None}


@pytest.fixture
def guarded(
    client: TestClient, run_settings: Settings, database: Engine, monkeypatch: pytest.MonkeyPatch
) -> Iterator[TestClient]:
    del client  # Only to have the results loaded.
    monkeypatch.setattr(people, "guesses", lambda: None)
    with Session(database) as db:
        for name, role in (("vi", "viewer"), ("en", "engineer"), ("ap", "approver")):
            people.add_account(db, name, role, "correct horse battery")  # type: ignore[arg-type]
    settings = run_settings.model_copy(update={"sign_in": True})
    with TestClient(create_app(settings), base_url="http://localhost") as test_client:
        yield test_client


def enter(client: TestClient, name: str, password: str = "correct horse battery") -> int:
    return client.post("/api/sign-in", json={"name": name, "password": password}).status_code


def test_nothing_is_read_without_signing_in(guarded: TestClient) -> None:
    for path in ("/overview", "/parts/1", "/records", "/all-parts", "/replay", "/ledger"):
        assert guarded.get(f"/api{path}").status_code == 401, path
    assert guarded.get("/api/me").json() == {"sign_in": True, "name": None, "role": None}
    assert guarded.get("/api/health").status_code == 200
    assert enter(guarded, "vi", "wrong") == 401
    assert enter(guarded, "nobody") == 401


def test_roles_decide_who_writes_and_who_approves(guarded: TestClient) -> None:
    stretch = {"title": "Steady", "content": {"kind": "stretch", "first": 1, "last": 100}}
    assert enter(guarded, "vi") == 200
    assert guarded.get("/api/overview").status_code == 200
    write(guarded, NOTE, 403)
    assert enter(guarded, "en") == 200
    assert write(guarded, NOTE)["by"] == "en"
    write(guarded, stretch, 403)
    assert enter(guarded, "ap") == 200
    write(guarded, stretch)


def test_signing_out_ends_the_session_on_the_server(guarded: TestClient) -> None:
    enter(guarded, "en")
    cookie = guarded.cookies[people.COOKIE]
    assert guarded.post("/api/sign-out").status_code == 204
    again = guarded.get("/api/records", headers={"cookie": f"mqi-session={cookie}"})
    assert again.status_code == 401


def test_a_new_password_ends_old_sessions(guarded: TestClient, database: Engine) -> None:
    enter(guarded, "en")
    assert guarded.get("/api/records").status_code == 200
    with Session(database) as db:
        people.add_account(db, "en", "engineer", "another long password")
        with pytest.raises(ValueError, match="12 characters"):
            people.add_account(db, "en", "engineer", "short")
    assert guarded.get("/api/records").status_code == 401


def test_passwords_are_not_stored(guarded: TestClient, database: Engine) -> None:
    del guarded
    with database.connect() as connection:
        stored = connection.execute(text("SELECT password FROM account")).scalars().all()
    assert all("horse" not in s for s in stored)
    assert len(set(stored)) == len(stored), "each has a salt of its own"
