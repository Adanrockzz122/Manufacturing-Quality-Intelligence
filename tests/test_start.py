"""First start: what runs, in which order, and when it is skipped. Every step is replaced."""

from pathlib import Path
from typing import Any

import pytest

from mqi.models import refit
from mqi.start import __main__ as start


@pytest.fixture
def ran(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> list[Any]:
    """The steps that ran. Each succeeds unless a test says otherwise."""
    calls: list[Any] = []

    def step(name: str) -> Any:
        def run(arguments: list[str] | None = None) -> int:
            calls.append((name, arguments) if arguments else name)
            return 0

        return run

    for name in ("data", "refit", "explain", "analytics", "db"):
        monkeypatch.setattr(getattr(start, name), "main", step(name))
    monkeypatch.setenv("MQI_ARTIFACTS_DIR", str(tmp_path))
    monkeypatch.setattr(start, "results_loaded", lambda _settings: True)
    return calls


ALL = ["data", "refit", "explain", ("analytics", ["build"]), "db"]


def test_everything_runs_once(ran: list[Any]) -> None:
    assert start.main([]) == 0
    assert ran == ALL
    assert start.main([]) == 0
    assert ran == ALL


def test_runs_again_if_the_code_or_the_database_changed(
    ran: list[Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    start.main([])
    monkeypatch.setattr(start, "fingerprint", lambda: "newer")
    start.main([])
    assert ran == ALL * 2
    monkeypatch.setattr(start, "results_loaded", lambda _settings: False)
    start.main([])
    assert ran == ALL * 3


def test_a_failure_stops_the_rest_and_is_retried(
    ran: list[Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    working = refit.main
    monkeypatch.setattr("mqi.models.refit.main", lambda: 1)
    assert start.main([]) == 1
    assert ran == ["data"]
    monkeypatch.setattr("mqi.models.refit.main", working)
    assert start.main([]) == 0
    assert ran == ["data", *ALL]


def test_a_local_copy_is_used_if_it_is_there(
    ran: list[Any],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    copy = tmp_path / "secom.zip"
    copy.touch()
    start.main(["--local-copy", str(copy)])
    assert ran[0] == ("data", ["--from-file", str(copy)])

    copy.unlink()
    monkeypatch.setattr(start, "fingerprint", lambda: "newer")
    monkeypatch.setattr("mqi.data.__main__.main", lambda _arguments: 1)
    assert start.main(["--local-copy", str(copy)]) == 1
    assert "save secom.zip in deploy/local" in capsys.readouterr().err


def test_fingerprint_follows_the_files_that_shape_the_results(tmp_path: Path) -> None:
    code = tmp_path / "src" / "mqi" / "a.py"
    code.parent.mkdir(parents=True)
    code.write_text("1", encoding="utf-8")
    before = start.fingerprint(tmp_path)
    (tmp_path / "README.md").write_text("x", encoding="utf-8")
    assert start.fingerprint(tmp_path) == before
    code.write_text("2", encoding="utf-8")
    assert start.fingerprint(tmp_path) != before
