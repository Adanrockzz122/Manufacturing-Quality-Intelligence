"""What routes share: the database, the model, and the limit on computing."""

from collections.abc import Iterator
from functools import cached_property
from typing import Annotated, Any

import numpy as np
import pandas as pd
from fastapi import Depends, Path, Request
from sklearn.base import BaseEstimator
from sqlalchemy import select
from sqlalchemy.orm import Session

from mqi.analytics.alerts import Timeline
from mqi.analytics.sceptic import Sceptic
from mqi.api import errors
from mqi.api.jobs import Jobs
from mqi.config import Settings
from mqi.data.columns import SIGNALS
from mqi.data.convert import parts_path
from mqi.db import tables as t
from mqi.db.engine import make_engine
from mqi.models.registry import load_model

SignalName = Annotated[str, Path(pattern=r"^S\d{3}$", examples=["S060"])]


class State:
    """What requests share: the database engine, and the model once someone needs it."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.engine = make_engine(settings)
        self._timeline: tuple[tuple[str, ...], Timeline] | None = None

    @cached_property
    def model(self) -> tuple[BaseEstimator, dict[str, Any]]:
        return load_model(self.settings.artifacts_dir / "models" / "chosen")

    @cached_property
    def parts(self) -> pd.DataFrame:
        """The whole table, for routes that work something out from it."""
        try:
            return pd.read_parquet(parts_path(self.settings.data_dir))
        except FileNotFoundError as error:
            raise errors.problem(503, "The parts are not available here.") from error

    @cached_property
    def readings(self) -> np.ndarray:
        return self.parts[SIGNALS].to_numpy(dtype=float)

    @property
    def background(self) -> np.ndarray:
        """Parts that a linear model's explanation is relative to. Tree models ignore it."""
        return self.readings

    @cached_property
    def sceptic(self) -> Sceptic:
        return Sceptic(self.parts, SIGNALS, self.settings.random_seed)

    @cached_property
    def jobs(self) -> Jobs:
        return Jobs(self.settings)

    def timeline(self, stand_ins: tuple[str, ...]) -> Timeline:
        """Kept between requests, because it is the same for every rule."""
        if self._timeline is None or self._timeline[0] != stand_ins:
            values = self.parts[list(stand_ins)].to_numpy(dtype=float)
            self._timeline = (stand_ins, Timeline(values, self.settings.random_seed))
        return self._timeline[1]


def get_state(request: Request) -> State:
    state: State = request.app.state.shared
    return state


def get_session(state: Annotated[State, Depends(get_state)]) -> Iterator[Session]:
    with Session(state.engine) as session:
        yield session


def computing() -> None:
    """Marks an endpoint that computes each time. Each app replaces it with its own limit."""


Db = Annotated[Session, Depends(get_session)]
Shared = Annotated[State, Depends(get_state)]


def active_run(db: Session) -> t.ModelRun:
    run = db.scalar(select(t.ModelRun).order_by(t.ModelRun.id.desc()).limit(1))
    if run is None:
        raise errors.problem(503, "No results are loaded yet. Run: python -m mqi.db")
    return run


def document(db: Session, name: str) -> dict[str, Any]:
    """A stored result that is read whole."""
    row = db.get(t.Analysis, name)
    if row is None:
        raise errors.problem(503, f"The {name.replace('_', ' ')} results are not loaded yet.")
    return row.content
