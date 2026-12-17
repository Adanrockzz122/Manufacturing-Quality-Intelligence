"""Alembic entry point. Uses the connection it is given, or the project settings."""

from alembic import context

from mqi.config import Settings
from mqi.db.engine import make_engine
from mqi.db.tables import Base


def run(connection) -> None:  # type: ignore[no-untyped-def]
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


existing = context.config.attributes.get("connection")
if existing is not None:
    run(existing)
else:
    with make_engine(Settings()).connect() as new:
        run(new)
