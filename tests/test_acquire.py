import hashlib
import http.client
from pathlib import Path

import pytest

from mqi.data import acquire as module
from mqi.data.acquire import AcquireError, acquire

GOOD = b"the expected archive"


@pytest.fixture
def source(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Stand in for UCI with a local file, so tests never use the network."""
    path = tmp_path / "remote.zip"
    path.write_bytes(GOOD)
    monkeypatch.setattr(module, "SOURCE_URL", path.as_uri())
    monkeypatch.setattr(module, "SHA256", hashlib.sha256(GOOD).hexdigest())
    return path


@pytest.mark.usefixtures("source")
def test_download_is_stored(tmp_path: Path) -> None:
    target = acquire(tmp_path / "raw")
    assert target.read_bytes() == GOOD


def test_verified_archive_is_reused_offline(source: Path, tmp_path: Path) -> None:
    acquire(tmp_path / "raw")
    source.unlink()
    assert acquire(tmp_path / "raw").read_bytes() == GOOD


def test_altered_download_is_rejected_and_leaves_nothing(source: Path, tmp_path: Path) -> None:
    source.write_bytes(GOOD + b"!")
    with pytest.raises(AcquireError, match="not the expected SECOM archive"):
        acquire(tmp_path / "raw")
    assert list((tmp_path / "raw").iterdir()) == []


@pytest.mark.usefixtures("source")
def test_damaged_stored_archive_is_replaced(tmp_path: Path) -> None:
    target = acquire(tmp_path / "raw")
    target.write_bytes(b"damaged")
    assert acquire(tmp_path / "raw").read_bytes() == GOOD


def test_local_copy_is_verified(source: Path, tmp_path: Path) -> None:
    copy = tmp_path / "copy.zip"
    copy.write_bytes(b"something else")
    with pytest.raises(AcquireError, match="not the expected SECOM archive"):
        acquire(tmp_path / "raw", copy)
    copy.write_bytes(GOOD)
    source.unlink()
    assert acquire(tmp_path / "raw", copy).read_bytes() == GOOD


def test_unreachable_source_suggests_a_local_copy(source: Path, tmp_path: Path) -> None:
    source.unlink()
    with pytest.raises(AcquireError, match="--from-file"):
        acquire(tmp_path / "raw")
    assert list((tmp_path / "raw").iterdir()) == []


@pytest.mark.usefixtures("source")
def test_interrupted_download_is_reported(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def cut_off(*_args: object) -> None:
        raise http.client.IncompleteRead(b"half")

    monkeypatch.setattr("shutil.copyfileobj", cut_off)
    with pytest.raises(AcquireError, match="--from-file"):
        acquire(tmp_path / "raw")
    assert list((tmp_path / "raw").iterdir()) == []
