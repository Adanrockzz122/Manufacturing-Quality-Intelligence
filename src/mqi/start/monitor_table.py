"""Work out the monitoring of one kept table, and store it.

Usage: python -m mqi.start.monitor_table ID

Run by the API in a process of its own, so that a large table cannot slow the interface down.
"""

import io
import json
import sys

import numpy as np
import pandas as pd
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from mqi.config import Settings
from mqi.db import tables as t
from mqi.db.engine import make_engine
from mqi.plant.anything import TableError, monitor_anything


def main(arguments: list[str] | None = None) -> int:
    given = sys.argv[1:] if arguments is None else arguments
    if len(given) != 1 or not given[0].isdigit():
        print("Give the number of a table.")
        return 2
    settings = Settings()
    engine = make_engine(settings)
    try:
        return work_out(engine, int(given[0]), settings.random_seed)
    finally:
        engine.dispose()


def work_out(engine: Engine, dataset: int, seed: int) -> int:
    with Session(engine) as db:
        row = db.get(t.Dataset, dataset)
        if row is None:
            print("There is no such table.")
            return 2
        row.status, row.detail = "working", "Working out the monitoring."
        db.commit()
        try:
            parts = pd.read_parquet(io.BytesIO(row.table))
            result = monitor_anything(parts, row.mapping["signals"], seed)
        except (TableError, ValueError, KeyError) as error:
            row.status, row.detail = "failed", str(error)
        else:
            # JSON cannot hold NaN, and the database refuses it.
            row.result = json.loads(json.dumps(_plain(result), allow_nan=False))
            row.status, row.detail = "ready", ""
        db.commit()
        return 0 if row.status == "ready" else 1


def _plain(value: object) -> object:
    """Missing numbers become empty, because JSON has no NaN and the database refuses it."""
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    if isinstance(value, list | tuple):
        return [_plain(v) for v in value]
    if isinstance(value, np.generic):
        value = value.item()
    if isinstance(value, float) and not np.isfinite(value):
        return None
    return value


if __name__ == "__main__":
    sys.exit(main())
