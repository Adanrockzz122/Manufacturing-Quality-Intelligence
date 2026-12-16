"""Settings, read from environment variables or a local .env file."""

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Every variable is prefixed with MQI_, for example MQI_DATA_DIR."""

    model_config = SettingsConfigDict(
        env_prefix="MQI_", env_file=".env", extra="forbid", frozen=True
    )

    data_dir: Path = Path("data")
    artifacts_dir: Path = Path("artifacts")
    random_seed: int = Field(default=42, ge=0, le=2**32 - 1)
