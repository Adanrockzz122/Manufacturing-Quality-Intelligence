from pathlib import Path

import pandas as pd
import pytest

from mqi.data import __main__ as command
from mqi.data.acquire import AcquireError
from mqi.data.synthetic import synthetic_parts


@pytest.fixture(autouse=True)
def data_dir(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Path:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("MQI_DATA_DIR", str(tmp_path / "data"))
    return tmp_path / "data"


def test_builds_the_parts_table(
    data_dir: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(command, "acquire", lambda raw, _copy: raw / "secom.zip")
    monkeypatch.setattr(command, "read_archive", lambda _archive: synthetic_parts(100))
    assert command.main([]) == 0
    assert "100 parts, 10 failed, 2000-01-01" in capsys.readouterr().out
    assert len(pd.read_parquet(data_dir / "interim" / "parts.parquet")) == 100


def test_failure_is_reported_without_a_table(
    data_dir: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def fail(_raw: Path, _copy: Path | None) -> Path:
        raise AcquireError("no network")

    monkeypatch.setattr(command, "acquire", fail)
    assert command.main([]) == 1
    assert "error: no network" in capsys.readouterr().err
    assert not data_dir.exists()


def test_table_with_errors_is_not_written(
    data_dir: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(command, "acquire", lambda raw, _copy: raw / "secom.zip")
    monkeypatch.setattr(
        command, "read_archive", lambda _archive: synthetic_parts(100).assign(failed=False)
    )
    assert command.main([]) == 1
    assert "Validation FAILED" in capsys.readouterr().out
    assert not data_dir.exists()
