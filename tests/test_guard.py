"""What protects an API without a login, and how the interface is served. Needs no database."""

from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import SecretStr

from mqi.api import guard
from mqi.api.app import create_app
from mqi.config import Settings
from mqi.db.engine import database_url


def client(**settings: object) -> TestClient:
    values = {"db_password": SecretStr("unused"), "db_port": 1} | settings
    app = create_app(Settings.model_validate(values))
    return TestClient(app, base_url="http://localhost")


@pytest.fixture
def built(tmp_path: Path) -> Path:
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<title>MQI</title>", encoding="utf-8")
    (tmp_path / "assets" / "index-abc.js").write_text("1", encoding="utf-8")
    return tmp_path


@pytest.mark.parametrize("host", ["evil.example", "localhost.evil.example", "192.168.1.5"])
def test_only_this_computers_names_are_answered(host: str) -> None:
    with client() as local:
        assert local.get("/api/health").status_code == 200
        assert local.get("/api/health", headers={"host": "127.0.0.1:8080"}).status_code == 200
        assert local.get("/api/health", headers={"host": host}).status_code == 400


def test_every_answer_is_protected(built: Path) -> None:
    with client(web_dir=built) as local:
        for path in ("/", "/signals", "/api/health", "/api/nothing"):
            headers = local.get(path).headers
            assert "frame-ancestors 'none'" in headers["content-security-policy"], path
            assert "unsafe-inline" not in headers["content-security-policy"].split("style-src")[0]
            assert headers["x-content-type-options"] == "nosniff"
        assert "cdn.jsdelivr.net" not in local.get("/api/ready").headers["content-security-policy"]


def test_another_site_cannot_write_through_the_browser() -> None:
    """A form on another page can send text, but not JSON, without asking first."""
    with client() as local:
        sent = local.post(
            "/api/scenarios", content='{"name": "x"}', headers={"content-type": "text/plain"}
        )
        assert sent.status_code == 422
        asked = local.options(
            "/api/scenarios/1",
            headers={"origin": "http://evil.example", "access-control-request-method": "DELETE"},
        )
        assert "access-control-allow-origin" not in asked.headers


def test_huge_requests_are_refused_before_they_are_read() -> None:
    with client() as local:
        response = local.post("/api/score", content=b"x" * (guard.MAX_BODY + 1))
        assert response.status_code == 413
        assert response.json()["error"]["code"] == "too_large"
        unsized = local.post("/api/score", content=iter([b"{}"]))
        assert unsized.status_code == 413


def test_rate_limit_forgets_after_a_minute() -> None:
    now = [0.0]
    limit = guard.RateLimit(2, clock=lambda: now[0])
    limit()
    now[0] = 10
    limit()
    with pytest.raises(HTTPException) as refused:
        limit()
    assert refused.value.status_code == 429
    assert refused.value.headers == {"Retry-After": "51"}
    now[0] = 60
    limit()


def test_limit_covers_what_is_computed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("mqi.api.app.COMPUTED_PER_MINUTE", 1)
    with client() as local:
        assert local.post("/api/score", json={}).status_code == 422
        refused = local.post("/api/simulate", json={})
        assert refused.status_code == 429
        assert int(refused.headers["retry-after"]) <= 61
        assert refused.json()["error"]["code"] == "too_many_requests"
        assert local.get("/api/health").status_code == 200


def test_interface_answers_its_own_addresses_and_no_others(built: Path) -> None:
    with client(web_dir=built) as local:
        for path in ("/", "/signals?signal=S060", "/queue/1398"):
            page = local.get(path)
            assert page.status_code == 200, path
            assert "MQI" in page.text
            assert page.headers["cache-control"] == "no-cache"
        assert "immutable" in local.get("/assets/index-abc.js").headers["cache-control"]
        assert local.get("/assets/index-old.js").status_code == 404
        assert local.get("/../pyproject.toml").status_code == 404
        missing = local.get("/api/nothing")
        assert missing.status_code == 404
        assert missing.json()["error"]["code"] == "not_found"
        assert local.put("/api/scenarios", json={}).status_code == 405


@pytest.mark.parametrize(
    "path", ["signals?search=%00", "parts?scored_by=%00", "parts?scored_by=%0A"]
)
def test_control_characters_are_refused_before_the_database(path: str) -> None:
    """The database cannot store a null character, so it must never get that far."""
    with client() as local:
        assert local.get(f"/api/{path}").status_code == 422
        saved = local.post("/api/scenarios", json={"name": "a\x00b", "assumptions": {}})
        assert any("name" in detail for detail in saved.json()["error"]["details"])


def test_password_can_come_from_a_file(tmp_path: Path) -> None:
    secret = tmp_path / "password"
    secret.write_text("from-file\n", encoding="utf-8")
    both = Settings.model_validate({"db_password": "given", "db_password_file": secret})
    assert database_url(both).password == "given"
    only = both.model_copy(update={"db_password": None})
    assert database_url(only).password == "from-file"
    with pytest.raises(RuntimeError, match="MQI_DB_PASSWORD"):
        database_url(only.model_copy(update={"db_password_file": None}))
