"""Connect to the database described by the settings."""

from sqlalchemy import URL, Engine, create_engine

from mqi.config import Settings


def database_url(settings: Settings, database: str | None = None) -> URL:
    if settings.db_password is None:
        raise RuntimeError("MQI_DB_PASSWORD is not set. Run: uv run python scripts/make_env.py")
    return URL.create(
        "postgresql+psycopg",
        username=settings.db_user,
        password=settings.db_password.get_secret_value(),
        host=settings.db_host,
        port=settings.db_port,
        database=database or settings.db_name,
    )


def make_engine(settings: Settings, database: str | None = None) -> Engine:
    return create_engine(database_url(settings, database), pool_pre_ping=True)
