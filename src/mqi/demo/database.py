"""The tables of the product in SQLite, which a browser can hold. PostgreSQL needs a server."""

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import JSON, DateTime, Dialect, Engine, create_engine, event, insert, select, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.pool import NullPool
from sqlalchemy.types import TypeDecorator

from mqi.db.tables import WRITTEN_BY_PEOPLE, Base

# 880,000 readings. Only the pages of signals and parts read them, and their answers are files.
LEFT_OUT = {"part_signal"}
# As in migrations/, for the tables that must never change.
SEALED = ("history", "forecast", "forecast_outcome")


class Utc(TypeDecorator[datetime]):
    """SQLite forgets the time zone, and PostgreSQL always answers in UTC."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, _dialect: Dialect) -> datetime | None:
        return None if value is None else value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, _dialect: Dialect) -> datetime | None:
        return None if value is None else value.replace(tzinfo=UTC)


def use_sqlite() -> None:
    """Change the description of the tables, for the rest of this process."""
    for table in Base.metadata.sorted_tables:
        for column in table.columns:
            if isinstance(column.type, JSONB | ARRAY):
                column.type = JSON()
            elif isinstance(column.type, DateTime) and column.type.timezone:
                column.type = Utc()


def open_file(path: Path) -> Engine:
    engine = create_engine(f"sqlite:///{path.as_posix()}", poolclass=NullPool)

    @event.listens_for(engine, "connect")
    def check_keys(connection: Any, _record: Any) -> None:
        connection.execute("PRAGMA foreign_keys = ON")

    return engine


def copy_results(source: Engine, path: Path) -> None:
    """Write the results, and none of what people wrote, to a new SQLite file."""
    tables = [t for t in Base.metadata.sorted_tables if t.name not in LEFT_OUT]
    with source.connect() as connection:
        rows = {
            t.name: [dict(r) for r in connection.execute(select(t)).mappings()]
            for t in tables
            if t.name not in WRITTEN_BY_PEOPLE
        }
    use_sqlite()
    target = open_file(path)
    Base.metadata.create_all(target)
    with target.begin() as connection:
        for table in tables:
            if rows.get(table.name):
                connection.execute(insert(table), rows[table.name])
        for name in SEALED:
            for action in ("UPDATE", "DELETE"):
                connection.execute(
                    text(
                        f"CREATE TRIGGER {name}_stays_{action.lower()} BEFORE {action} ON {name} "
                        f"BEGIN SELECT RAISE(ABORT, '{name} cannot be altered'); END"
                    )
                )
    with target.connect().execution_options(isolation_level="AUTOCOMMIT") as connection:
        connection.execute(text("VACUUM"))
    target.dispose()
