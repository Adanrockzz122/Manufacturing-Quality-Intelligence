"""Run against a real PostgreSQL: uv run pytest -m database"""

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from psycopg.errors import CheckViolation
from sqlalchemy import Engine, inspect, text

from mqi.config import Settings
from mqi.data.columns import PART_ID, SIGNALS
from mqi.db import __main__ as command
from mqi.db.load import Inputs, load, read_inputs
from mqi.db.tables import Base

pytestmark = pytest.mark.database


@pytest.fixture(scope="module")
def inputs(run_settings: Settings) -> Inputs:
    return read_inputs(run_settings)


@pytest.fixture(autouse=True)
def schema(database: Engine) -> None:
    command.migrate(database)


def contents(engine: Engine) -> dict[str, list[tuple[object, ...]]]:
    """Every row of every loaded table, apart from when it was loaded."""
    with engine.connect() as connection:
        found = {}
        for table in Base.metadata.sorted_tables:
            columns = [c for c in table.columns if c.name != "loaded_at"]
            rows = connection.execute(table.select().with_only_columns(*columns)).all()
            found[table.name] = sorted((tuple(row) for row in rows), key=repr)
        return found


def test_migrations_match_the_models_and_reverse(database: Engine) -> None:
    with database.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), Base.metadata) == []
    command.migrate(database, "base")
    assert inspect(database).get_table_names() == ["alembic_version"]
    command.migrate(database)
    assert len(inspect(database).get_table_names()) == len(Base.metadata.tables) + 1


def test_loading_twice_changes_nothing_and_keeps_scenarios(
    database: Engine, inputs: Inputs
) -> None:
    first_counts = load(database, inputs)
    with database.begin() as connection:
        connection.execute(text("INSERT INTO scenario (name, assumptions) VALUES ('mine', '{}')"))
    first = contents(database)
    assert load(database, inputs) == first_counts
    assert contents(database) == first
    assert len(first["scenario"]) == 1
    assert first_counts["part"] == 400
    assert first_counts["part_explanation"] == 10 * first_counts["part_score"]


def test_stored_values_equal_the_files(database: Engine, inputs: Inputs) -> None:
    load(database, inputs)
    with database.connect() as connection:
        stored = pd.read_sql(text("SELECT * FROM part_signal"), connection)
        risk = pd.read_sql(
            text("SELECT part_id, risk FROM part_score ORDER BY part_id"), connection
        )
    wide = stored.pivot_table(index=PART_ID, columns="signal", values="value")[SIGNALS]
    np.testing.assert_array_equal(wide.to_numpy(), inputs.parts[SIGNALS].to_numpy())
    expected = inputs.scores.sort_values(PART_ID)["risk"].to_numpy()
    np.testing.assert_array_equal(risk["risk"].to_numpy(), expected)


def test_failed_load_leaves_the_old_results(database: Engine, inputs: Inputs) -> None:
    load(database, inputs)
    before = contents(database)
    broken = replace(inputs, scores=inputs.scores.assign(risk=1.5))
    with pytest.raises(CheckViolation, match="risk_is_a_probability"):
        load(database, broken)
    assert contents(database) == before


def test_command_loads_everything(
    database: Engine, run_settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(command, "Settings", lambda: run_settings)
    assert command.main() == 0
    with database.connect() as connection:
        assert connection.execute(text("SELECT model FROM model_run")).scalar_one()


def test_wrong_password_is_explained(
    run_settings: Settings, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    wrong = run_settings.model_copy(update={"db_port": 1})
    monkeypatch.setattr(command, "Settings", lambda: wrong)
    assert command.main() == 1
    assert "no database at 127.0.0.1:1" in capsys.readouterr().err
