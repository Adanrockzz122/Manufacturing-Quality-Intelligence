"""Settings, read from environment variables or a local .env file."""

from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Every variable is prefixed with MQI_, for example MQI_DATA_DIR."""

    model_config = SettingsConfigDict(
        env_prefix="MQI_", env_file=".env", extra="forbid", frozen=True
    )

    data_dir: Path = Path("data")
    artifacts_dir: Path = Path("artifacts")
    random_seed: int = Field(default=42, ge=0, le=2**32 - 1)

    db_host: str = "127.0.0.1"
    db_port: int = Field(default=5433, ge=1, le=65535)
    db_name: str = "mqi"
    db_user: str = "mqi"
    # No default: a missing password should fail clearly, not connect by accident.
    db_password: SecretStr | None = None
    # Used if there is no password above. Containers share the password this way.
    db_password_file: Path | None = None

    # Ask people to sign in. Off, because the product serves one computer. See docs/RUNBOOK.md.
    sign_in: bool = False

    # The built interface. Without it, only the API is served.
    web_dir: Path | None = None
