"""Create the tables and load the results.

Usage: uv run python -m mqi.db
Needs a running database: see docs/RUNBOOK.md.
"""

import sys
import time
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine
from sqlalchemy.exc import OperationalError

from mqi.config import Settings
from mqi.db.engine import make_engine
from mqi.db.load import LoadError, load, read_inputs

ALEMBIC_INI = Path(__file__).resolve().parents[3] / "alembic.ini"


def migrate(engine: Engine, revision: str = "head") -> None:
    """Move the schema to a revision, in either direction."""
    config = Config(ALEMBIC_INI)
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        if revision == "base":
            command.downgrade(config, revision)
        else:
            command.upgrade(config, revision)


def main() -> int:
    settings = Settings()
    started = time.perf_counter()
    try:
        inputs = read_inputs(settings)
        engine = make_engine(settings)
        migrate(engine)
        counts = load(engine, inputs)
        engine.dispose()
    except (LoadError, RuntimeError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    except OperationalError:
        where = f"{settings.db_host}:{settings.db_port}"
        print(f"error: no database at {where}, or its password differs", file=sys.stderr)
        return 1
    for name, count in counts.items():
        print(f"{name}: {count} rows")
    print(f"loaded in {time.perf_counter() - started:.1f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
