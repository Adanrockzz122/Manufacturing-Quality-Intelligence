from pathlib import Path

import pytest
from pydantic import ValidationError

from mqi.config import Settings


@pytest.fixture(autouse=True)
def isolated(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """Keep the developer's own .env and variables out of the tests."""
    monkeypatch.chdir(tmp_path)
    for name in ("MQI_DATA_DIR", "MQI_ARTIFACTS_DIR", "MQI_RANDOM_SEED"):
        monkeypatch.delenv(name, raising=False)


def test_defaults() -> None:
    settings = Settings()
    assert settings.data_dir == Path("data")
    assert settings.random_seed == 42


def test_environment_overrides_the_env_file(monkeypatch: pytest.MonkeyPatch) -> None:
    Path(".env").write_text("MQI_RANDOM_SEED=1\nMQI_DATA_DIR=from_file\n", encoding="utf-8")
    monkeypatch.setenv("MQI_RANDOM_SEED", "2")
    settings = Settings()
    assert settings.random_seed == 2
    assert settings.data_dir == Path("from_file")


def test_invalid_seed_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("MQI_RANDOM_SEED", "-1")
    with pytest.raises(ValidationError, match="random_seed"):
        Settings()


def test_misspelled_setting_in_env_file_is_rejected() -> None:
    Path(".env").write_text("MQI_RANDOM_SED=1\n", encoding="utf-8")
    with pytest.raises(ValidationError, match="random_sed"):
        Settings()
