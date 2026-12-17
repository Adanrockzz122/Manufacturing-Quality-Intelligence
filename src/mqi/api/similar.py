"""Routes that set things side by side: parts with parts, and events with earlier cases."""

from datetime import datetime
from typing import Annotated

import numpy as np
import pandas as pd
from fastapi import APIRouter, Depends, Path, Query
from pydantic import Field
from scipy import stats
from sqlalchemy import select

from mqi.api import errors
from mqi.api import models as m
from mqi.api.deps import Db, Shared, State, computing, document
from mqi.data.columns import FAILED, PART_ID, SIGNALS, TESTED_AT
from mqi.db import tables as t

router = APIRouter(prefix="/api", tags=["comparing"])
PartId = Annotated[int, Path(ge=1, le=2**31 - 1)]
FAR = 3.0


class PairSignal(m.Response):
    signal: str
    first: float | None
    second: float | None
    difference: float | None = Field(description="In spreads of passed parts over the record")


class Pair(m.Response):
    first: int
    second: int | None = Field(description="Empty when compared with passed parts of its period")
    against: str
    apart: int = Field(description="Signals that differ by more than three spreads")
    usual_apart: m.Interval = Field(description="The same for random pairs made close in time")
    signals: list[PairSignal]


class Neighbour(m.Response):
    part_id: int
    tested_at: datetime
    distance: float = Field(description="1 is the typical distance between parts of that time")
    failed: bool | None


class Neighbours(m.Response):
    part_id: int
    days: int
    candidates: int
    families: int
    nearest: list[Neighbour]


class SimilarEvent(m.Response):
    """Something that happened before, and how much of it is the same."""

    title: str
    case: int | None
    event: int | None
    shared: int
    of: int
    by_chance: float = Field(description="Signals shared on average by unrelated events this size")
    p: float
    decision: str


def _scaled(state: State) -> np.ndarray:
    """Every reading in spreads from the middle of passed parts. Constant signals are empty."""
    # pandas skips missing values without a warning for signals that have none at all.
    passed = pd.DataFrame(state.readings[~state.parts[FAILED].to_numpy()])
    low, middle, high = (passed.quantile(q).to_numpy() for q in (0.25, 0.5, 0.75))
    spread = (high - low) / 1.349
    return np.asarray((state.readings - middle) / np.where(spread > 0, spread, np.nan))


def _row(state: State, part_id: int) -> int:
    rows = np.flatnonzero(state.parts[PART_ID].to_numpy() == part_id)
    if len(rows) == 0:
        raise errors.problem(404, f"There is no part {part_id}.")
    return int(rows[0])


@router.get("/pairs/{first}", dependencies=[Depends(computing)])
def compare_parts(
    db: Db,
    state: Shared,
    first: PartId,
    second: Annotated[int | None, Query(ge=1, le=2**31 - 1)] = None,
) -> Pair:
    """Two parts signal by signal, or one part and the passed parts of its period."""
    scaled = _scaled(state)
    a = _row(state, first)
    if second is None:
        part = db.get(t.Part, first)
        assert part is not None
        mates = db.scalars(
            select(t.Part.part_id).where(
                t.Part.period == part.period, ~t.Part.failed, t.Part.part_id != first
            )
        ).all()
        rows = np.flatnonzero(np.isin(state.parts[PART_ID].to_numpy(), mates))
        other, plain = (pd.DataFrame(x[rows]).median().to_numpy() for x in (scaled, state.readings))
        against = f"the middle of {len(rows)} passed parts from the same period"
    else:
        b = _row(state, second)
        other, plain = scaled[b], state.readings[b]
        against = f"part {second}"
    difference = scaled[a] - other
    rng = np.random.default_rng(0)
    starts = rng.integers(0, max(1, len(scaled) - 60), 400)
    gaps = rng.integers(1, 60, 400)
    ends = np.minimum(starts + gaps, len(scaled) - 1)
    usual = (np.abs(scaled[starts] - scaled[ends]) > FAR).sum(axis=1)
    apart = int((np.abs(difference) > FAR).sum())
    return Pair(
        first=first,
        second=second,
        against=against,
        apart=apart,
        usual_apart=m.Interval(
            value=float(np.median(usual)),
            low=float(np.quantile(usual, 0.025)),
            high=float(np.quantile(usual, 0.975)),
        ),
        signals=[
            PairSignal(signal=s, first=_n(x), second=_n(y), difference=_n(d))
            for s, x, y, d in zip(SIGNALS, state.readings[a], plain, difference, strict=True)
        ],
    )


def _apart(one: np.ndarray, two: np.ndarray) -> np.ndarray:
    """Average distance over the families that both parts have a reading for."""
    return pd.DataFrame(np.abs(one - two)).mean(axis=1).to_numpy()


def _n(value: float) -> float | None:
    return None if np.isnan(value) else float(value)


@router.get("/parts/{part_id}/neighbours", dependencies=[Depends(computing)])
def neighbours(
    db: Db,
    state: Shared,
    part_id: PartId,
    days: Annotated[int, Query(ge=1, le=90)] = 2,
    show_results: bool = False,
) -> Neighbours:
    """The parts most like this one, from around the same time, by one signal per family."""
    families = document(db, "families")["families"]
    columns = [SIGNALS.index(f["representative"]) for f in families]
    scaled = np.clip(_scaled(state)[:, columns], -6, 6)
    row = _row(state, part_id)
    times = state.parts[TESTED_AT]
    near = (times - times.iloc[row]).abs().dt.total_seconds().to_numpy() <= days * 86400
    near[row] = False
    candidates = np.flatnonzero(near)
    if len(candidates) < 5:
        raise errors.problem(422, f"Only {len(candidates)} parts were made that close in time.")
    distance = _apart(scaled[candidates], scaled[row])
    rng = np.random.default_rng(0)
    one, two = (rng.choice(candidates, 300) for _ in range(2))
    other = one != two
    typical = float(np.median(_apart(scaled[one[other]], scaled[two[other]])))
    order = np.argsort(distance)[:5]
    chosen = state.parts.iloc[candidates[order]]
    return Neighbours(
        part_id=part_id,
        days=days,
        candidates=len(candidates),
        families=len(columns),
        nearest=[
            Neighbour(
                part_id=int(p),
                tested_at=at,
                distance=float(d / typical),
                failed=bool(failed) if show_results else None,
            )
            for p, at, failed, d in zip(
                chosen[PART_ID], chosen[TESTED_AT], chosen[FAILED], distance[order], strict=True
            )
        ],
    )


@router.get("/events/{event}/similar")
def similar_events(db: Db, event: Annotated[int, Path(ge=1, le=1000)]) -> list[SimilarEvent]:
    """Earlier events and cases that involved the same signals, most alike first."""
    events = document(db, "events")["events"]
    this = next((e for e in events if e["event"] == event), None)
    if this is None:
        raise errors.problem(404, f"There is no event {event}.")
    signals = set(this["readings"])
    varying = document(db, "onsets")["compared"]
    found = [
        _alike(signals, set(e["readings"]), varying, f"Event around part {e['part']}", e["event"])
        for e in events
        if e["event"] != event
    ]
    cases = db.scalars(
        select(t.Record).where(t.Record.kind == "case", t.Record.removed_at.is_(None))
    )
    for case in cases:
        signature = set(case.content.get("signature", []))
        # A case about this very event is listed with the event, not as something similar.
        if signature and case.about != f"event:{event}":
            alike = _alike(signals, signature, varying, case.title, None)
            alike.case, alike.decision = case.id, case.content["decision"]
            found.append(alike)
    return sorted(found, key=lambda s: s.p)


def _alike(
    this: set[str], other: set[str], varying: int, title: str, event: int | None
) -> SimilarEvent:
    shared = len(this & other)
    p = stats.hypergeom.sf(shared - 1, varying, len(this), len(other)) if this and other else 1.0
    return SimilarEvent(
        title=title,
        case=None,
        event=event,
        shared=shared,
        of=len(other),
        by_chance=len(this) * len(other) / max(1, varying),
        p=float(p),
        decision="",
    )
