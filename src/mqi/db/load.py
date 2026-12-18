"""Replace the stored results with the files produced by the earlier steps."""

import json
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd
from psycopg import Connection as PostgresConnection
from psycopg import sql
from sqlalchemy import Connection, Engine, insert, text

from mqi.analytics.documents import DOCUMENTS
from mqi.analytics.robustness import MAIN_RUN
from mqi.config import Settings
from mqi.data.columns import FAILED, PART_ID, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path
from mqi.data.periods import time_blocks
from mqi.db.ledger import ledger, published, published_league
from mqi.db.tables import WRITTEN_BY_PEOPLE, Analysis, Base, ModelRun
from mqi.models.manifest import describe_data

KEPT = set(WRITTEN_BY_PEOPLE)


class LoadError(Exception):
    """The files are missing or do not belong together."""


@dataclass(frozen=True)
class Inputs:
    parts: pd.DataFrame
    scores: pd.DataFrame
    contributions: pd.DataFrame
    tables: dict[str, pd.DataFrame]
    model: dict[str, Any]
    explanations: dict[str, Any]
    holdout: dict[str, Any]
    development: dict[str, Any]
    robustness: dict[str, Any]
    documents: dict[str, Any]


def read_inputs(settings: Settings) -> Inputs:
    """Read every file, and refuse a mixture made from different data."""
    artifacts = settings.artifacts_dir
    try:
        model = _read_json(artifacts / "models" / "chosen" / "record.json")
        parts = pd.read_parquet(parts_path(settings.data_dir))
        inputs = Inputs(
            parts=parts,
            scores=pd.read_parquet(artifacts / "scores" / "scores.parquet"),
            contributions=pd.read_parquet(artifacts / "scores" / "contributions.parquet"),
            tables={
                path.stem: pd.read_parquet(path)
                for path in sorted((artifacts / "analytics").glob("*.parquet"))
            },
            model=model,
            explanations=_read_json(artifacts / "runs" / "explanations.json"),
            holdout=_read_json(artifacts / "runs" / "holdout.json"),
            development=development_results(artifacts / "runs", model),
            robustness=_read_json(artifacts / "runs" / "robustness.json"),
            documents={
                name: _read_json(artifacts / "analytics" / f"{name}.json") for name in DOCUMENTS
            },
        )
    except FileNotFoundError as error:
        raise LoadError(f"missing file: {error.filename or error}") from error
    expected = {"periods", "weekly_failures", "signal_summary", "signal_by_period", "shifts"}
    missing = (expected | {"model_health", "capacity", "part_summary"}) - set(inputs.tables)
    if missing:
        raise LoadError(f"missing analytics tables: {sorted(missing)}")
    current = describe_data(parts, inputs.model["data"]["development_parts"])
    for name in ("model", "explanations", "holdout", "development", "robustness"):
        if getattr(inputs, name)["data"] != current:
            raise LoadError(f"the {name} file was made from different data than the parts table")
    return inputs


def development_results(runs: Path, model: dict[str, Any]) -> dict[str, Any]:
    """Development results of the very model that was scored on the holdout.

    Calibration averages several fitted models, which changes their ranking of parts. The
    results before calibration therefore describe another model.
    """
    plain = _read_json(runs / f"candidate_{model['chosen']}.json")
    if not model["calibrated"]:
        return plain
    final = _read_json(runs / "calibration.json")
    if final["data"] != plain["data"] or final["model"] != model["chosen"]:
        raise LoadError("the calibration file belongs to another model or other data")
    return {
        "data": final["data"],
        "stratified": final["stratified"],
        "later_production": final["later_production"],
        # Only run before calibration. See docs/MODEL_CARD.md.
        "permutation_p": plain["permutation_p"],
    }


def load(engine: Engine, inputs: Inputs) -> dict[str, int]:
    """Replace everything except saved scenarios, in one transaction."""
    with engine.begin() as connection:
        replaced = [t.name for t in Base.metadata.sorted_tables if t.name not in KEPT]
        connection.execute(text(f"TRUNCATE {', '.join(replaced)} RESTART IDENTITY"))
        for table, frame in _frames(inputs):
            _copy(connection, table, frame)
        connection.execute(insert(ModelRun).values(_model_run(inputs)))
        documents = inputs.documents | {
            "ledger": ledger(inputs.documents),
            "league": published_league(),
            "adaptation": published("adaptation"),
            "uncertainty": published("uncertainty"),
        }
        connection.execute(
            insert(Analysis),
            [{"name": name, "content": content} for name, content in documents.items()],
        )
        connection.execute(text("ANALYZE"))
        return {
            name: connection.execute(text(f"SELECT count(*) FROM {name}")).scalar_one()
            for name in replaced
        }


def _frames(inputs: Inputs) -> Iterator[tuple[str, pd.DataFrame]]:
    """Every table in an order that satisfies the foreign keys."""
    parts, tables = inputs.parts, inputs.tables
    yield "period", tables["periods"]
    yield "weekly_failure", tables["weekly_failures"]
    described = parts[[PART_ID, TESTED_AT, FAILED]].assign(period=time_blocks(len(parts)))
    yield "part", described.merge(tables["part_summary"], on=PART_ID, validate="one_to_one")
    yield "signal_stat", tables["signal_summary"]
    yield "signal_period", tables["signal_by_period"]
    yield "drift_stat", tables["shifts"]
    health = tables["model_health"]
    yield "model_health", health.assign(position=range(len(health)))
    yield "capacity", tables["capacity"]
    yield "part_score", inputs.scores
    yield "part_explanation", inputs.contributions
    measured = parts.melt(PART_ID, SIGNALS, var_name="signal", value_name="value")
    yield "part_signal", measured.dropna(subset="value")


def _copy(connection: Connection, table: str, frame: pd.DataFrame) -> None:
    """COPY is many times faster than INSERT for the 880,000 measurements."""
    driver = connection.connection.driver_connection
    assert isinstance(driver, PostgresConnection)
    statement = sql.SQL("COPY {} ({}) FROM STDIN").format(
        sql.Identifier(table), sql.SQL(", ").join(map(sql.Identifier, frame.columns))
    )
    # Plain Python values, with None for missing ones.
    rows = frame.astype(object).where(frame.notna(), None).itertuples(index=False, name=None)
    with driver.cursor() as cursor, cursor.copy(statement) as copy:
        for row in rows:
            copy.write_row([list(v) if hasattr(v, "tolist") and v.ndim else v for v in row])


def _model_run(inputs: Inputs) -> dict[str, Any]:
    return {
        "model": inputs.model["chosen"],
        "calibrated": inputs.model["calibrated"],
        "commit": inputs.model["environment"]["commit"],
        "data_sha256": inputs.model["data"]["sha256"],
        "record": {
            "protocol": inputs.model["protocol"],
            "data": inputs.model["data"],
            "holdout": inputs.holdout["results"],
            "development": {
                name: inputs.development[name]
                for name in ("stratified", "later_production", "permutation_p")
            },
            "links_check": inputs.robustness["links"],
            "shifts_expected": [
                row for row in inputs.robustness["shifts"] if row["run"] == MAIN_RUN
            ],
            "explanation_scale": inputs.explanations["scale"],
            "explanation_folds": inputs.explanations["folds"],
            "signals_ever_in_top_10": inputs.explanations["ever_in_top_10"],
            "stable_signals": inputs.explanations["signals"],
        },
    }


def _read_json(path: Path) -> dict[str, Any]:
    content: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return content
