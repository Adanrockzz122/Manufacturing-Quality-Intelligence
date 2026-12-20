"""Run the product's own API inside a visitor's browser.

Pyodide runs Python there, but without threads, other processes or PostgreSQL, and with
libraries that are somewhat older. `prepare` bridges those differences and nothing else: every
route and every calculation is the product's own code. frontend/demo/check.mjs compares the answers.
"""

import io
import os
import sys
import types
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from fastapi import FastAPI

NOT_HERE = (
    "This takes a whole computer several minutes, so the online demo leaves it out. "
    "The repository says how to run it on your own."
)


class Product:
    """The API with its data in one folder, which holds product.sqlite."""

    def __init__(self, folder: Path) -> None:
        self.file = folder / "product.sqlite"
        os.environ["MQI_DATA_DIR"] = str(folder / "data")
        os.environ["MQI_ARTIFACTS_DIR"] = str(folder / "artifacts")
        self.tables: list[int] = []
        prepare(self.file, self.tables)
        from mqi.api.app import create_app

        self.app: FastAPI = create_app()
        self.changed = self.file.stat().st_mtime_ns

    async def open(self) -> None:
        self.life = self.app.router.lifespan_context(self.app)
        await self.life.__aenter__()

    async def ask(
        self, method: str, target: str, body: Any, kind: str
    ) -> tuple[int, dict[str, str], bytes]:
        from mqi.demo.ask import ask

        # JavaScript hands over a view of its own memory.
        given = bytes(body.to_py()) if hasattr(body, "to_py") else bytes(body)
        return await ask(self.app, method, target, given, kind)

    def finish(self) -> None:
        """Work out the tables that were asked for. Call it once the answer has been given."""
        from mqi.start.monitor_table import work_out

        state = self.app.state.shared
        while self.tables:
            work_out(state.engine, self.tables.pop(0), state.settings.random_seed)

    def saved(self) -> bytes | None:
        """The database, if it has changed since this was last asked."""
        now = self.file.stat().st_mtime_ns
        if now == self.changed:
            return None
        self.changed = now
        return self.file.read_bytes()


def prepare(database: Path, tables: list[int]) -> None:
    # Only other kinds of model are explained with it. LightGBM explains itself.
    sys.modules.setdefault("shap", types.ModuleType("shap"))
    import anyio.to_thread

    async def at_once(call: Callable[..., Any], *given: Any, **_options: Any) -> Any:
        return call(*given)

    anyio.to_thread.run_sync = at_once  # type: ignore[assignment]

    from mqi.api import deps, errors, jobs, plant
    from mqi.demo.database import open_file, use_sqlite

    use_sqlite()

    def remember(_self: plant.Monitor, dataset: int) -> None:
        tables.append(dataset)

    def refuse(_self: jobs.Jobs, _name: str) -> None:
        raise errors.problem(503, NOT_HERE)

    replaced: dict[Any, tuple[str, Callable[..., Any]]] = {
        deps: ("make_engine", lambda _settings: open_file(database)),
        plant.Monitor: ("ask", remember),
        jobs.Jobs: ("start", refuse),
    }
    for owner, (name, ours) in replaced.items():
        setattr(owner, name, ours)
    pack_tables_simply()
    calibrate_on_log_odds()


def packed(table: pd.DataFrame) -> bytes:
    """A table without the library for Parquet, which alone is 10 MB and takes seconds to start."""
    content = io.BytesIO()
    columns = {str(name): column.to_numpy() for name, column in table.items()}
    np.savez_compressed(content, allow_pickle=True, **columns)
    return content.getvalue()


def unpacked(source: Any, columns: list[str] | None = None) -> pd.DataFrame:
    # Only tables that this same program packed are ever read.
    with np.load(source, allow_pickle=True) as content:
        return pd.DataFrame({name: content[name] for name in columns or content.files})


def pack_tables_simply() -> None:
    def to_parquet(table: pd.DataFrame, path: Any, **_options: Any) -> None:
        path.write(packed(table))

    replaced: tuple[tuple[Any, str, Callable[..., Any]], ...] = (
        (pd.DataFrame, "to_parquet", to_parquet),
        (pd, "read_parquet", unpacked),
    )
    for owner, name, ours in replaced:
        setattr(owner, name, ours)


def calibrate_on_log_odds() -> None:
    """Read the published model as the version of scikit-learn that saved it does.

    That version calibrates the log-odds of a score. An older one loads the same
    file without complaint, works on the score itself, and gives wrong risks.
    """
    from sklearn import calibration

    if hasattr(calibration, "_ensure_logits"):
        return
    from scipy.special import logit

    def predict_proba(self: Any, values: Any) -> np.ndarray:
        score = self.estimator.predict_proba(values)[:, 1]
        tiny = np.finfo(score.dtype).eps
        risk = self.calibrators[0].predict(logit(np.clip(score, tiny, 1 - tiny)))
        return np.column_stack([1 - risk, risk])

    calibration._CalibratedClassifier.predict_proba = predict_proba
