"""Routes for finding parts, seeing every shift at once, and checking the data itself."""

from datetime import date, datetime, timedelta
from importlib.metadata import version
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query
from pydantic import Field
from sqlalchemy import func, select

from mqi.analytics.landscape import family_order, landscape
from mqi.analytics.monitoring import MATERIAL_SHIFT
from mqi.api import errors, progress
from mqi.api import models as m
from mqi.api.deps import Db, Shared, active_run, computing, document
from mqi.data.columns import SIGNALS
from mqi.db import tables as t

router = APIRouter(prefix="/api")


class About(m.Response):
    """What a figure rests on, so that it can be quoted with its source."""

    version: str
    commit: str = Field(description="The code that scored the published model")
    data_sha256: str
    parts: int
    credit: str


class Progress(m.Response):
    step: int
    steps: int
    title: str
    done: bool
    failed: bool


class PartRow(m.Response):
    part_id: int
    tested_at: datetime
    period: int
    measured: int
    far_signals: int | None = Field(
        description="Signals more than three spreads from what was usual before its period"
    )
    failed: bool | None = Field(description="Hidden unless results are asked for")


class PartList(m.Response):
    total: int
    items: list[PartRow]


class DriftRow(m.Response):
    """One signal in every period. The first period has nothing to compare with."""

    signal: str
    median: list[float | None]
    missing: list[float]
    shift_index: list[float | None]
    shifted: list[bool]
    readings_shifted: list[bool]
    measuring_changed: list[bool]


class DriftMap(m.Response):
    threshold: float
    signals: list[DriftRow]


class Finding(m.Response):
    severity: Literal["error", "warning"]
    rule: str
    message: str
    affected: list[str]


class Gap(m.Response):
    start: datetime
    end: datetime
    hours: float
    next_part: int


class DayCount(m.Response):
    day: date
    parts: int


class DataQuality(m.Response):
    parts: int
    signals: int
    missing_share: float
    ok: bool
    findings: list[Finding]
    gaps: list[Gap]
    days: list[DayCount]


class Family(m.Response):
    family: int
    signals: list[str]
    representative: str
    likeness: float = Field(description="Average rank correlation between members, within periods")
    stability: float = Field(
        description="How often two members stay together when half of the parts are drawn again"
    )


class Families(m.Response):
    families: list[Family]
    twins: dict[str, list[str]] = Field(description="Signals that nearly repeat each one")
    likeness: dict[str, list[float]] = Field(
        description="How much each part resembles the one before, as it is and without the trend"
    )


@router.get("/about", tags=["status"])
def about(db: Db) -> About:
    """The version, the data and the credit behind every figure."""
    from mqi.api.app import CREDIT

    run = active_run(db)
    return About(
        version=version("mqi"),
        commit=run.commit,
        data_sha256=run.data_sha256,
        parts=run.record["data"]["parts"],
        credit=CREDIT,
    )


@router.get("/progress", tags=["status"])
def start_progress(state: Shared) -> Progress:
    """How far the first start has come. It needs no database."""
    return Progress.model_validate(progress.read(state.settings.artifacts_dir))


@router.get("/all-parts", tags=["parts"])
def all_parts(
    db: Db,
    number: Annotated[int | None, Query(ge=1, le=2**31 - 1, description="One part")] = None,
    period: Annotated[int | None, Query(ge=0, le=1000)] = None,
    start: date | None = None,
    end: date | None = None,
    result: Literal["all", "failed", "passed"] = "all",
    show_results: bool = False,
    sort: Literal["time", "far"] = "time",
    descending: bool = False,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
) -> PartList:
    """Every part, scored or not. Choosing by result also shows results."""
    query = select(t.Part)
    if number is not None:
        query = query.where(t.Part.part_id == number)
    if period is not None:
        query = query.where(t.Part.period == period)
    if start is not None:
        query = query.where(t.Part.tested_at >= start)
    if end is not None:
        query = query.where(t.Part.tested_at < end + timedelta(days=1))
    if result != "all":
        query = query.where(t.Part.failed.is_(result == "failed"))
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    column = t.Part.far_signals if sort == "far" else t.Part.part_id
    order = column.desc().nulls_last() if descending else column.asc().nulls_last()
    rows = db.scalars(query.order_by(order, t.Part.part_id).limit(limit).offset(offset)).all()
    shown = show_results or result != "all"
    return PartList(
        total=total,
        items=[
            PartRow(
                part_id=row.part_id,
                tested_at=row.tested_at,
                period=row.period,
                measured=row.measured,
                far_signals=row.far_signals,
                failed=row.failed if shown else None,
            )
            for row in rows
        ],
    )


@router.get("/drift-map", tags=["results"])
def drift_map(db: Db) -> DriftMap:
    """Every signal in every period at once."""
    rows: dict[str, DriftRow] = {}
    order = (t.SignalPeriod.signal, t.SignalPeriod.period)
    for cell in db.scalars(select(t.SignalPeriod).order_by(*order)):
        row = rows.setdefault(
            cell.signal,
            DriftRow(
                signal=cell.signal,
                median=[],
                missing=[],
                shift_index=[],
                shifted=[],
                readings_shifted=[],
                measuring_changed=[],
            ),
        )
        row.median.append(cell.median)
        row.missing.append(cell.missing)
        row.shift_index.append(cell.shift_index)
        row.shifted.append(bool(cell.shifted))
        row.readings_shifted.append(bool(cell.readings_shifted))
        row.measuring_changed.append(bool(cell.measuring_changed))
    return DriftMap(threshold=MATERIAL_SHIFT, signals=list(rows.values()))


@router.get("/data-quality", tags=["results"])
def data_quality(db: Db) -> DataQuality:
    """What was checked before anything else was worked out, and what stood out."""
    return DataQuality.model_validate(document(db, "data_quality"))


@router.get("/families", tags=["signals"])
def signal_families(db: Db) -> Families:
    """Signals that move together. A family is a statistical group, not a machine or a step."""
    return Families.model_validate(document(db, "families"))


class Landscape(m.Response):
    shuffled: bool
    signals: list[str] = Field(description="Ordered family by family")
    start: int
    end: int
    parts: list[int] = Field(description="The first part of each stretch; empty when shuffled")
    dates: list[str]
    cells: list[list[float | None]] = Field(
        description="Signal by stretch: the median distance from usual, in spreads"
    )


@router.get("/landscape", dependencies=[Depends(computing)])
def process_landscape(
    db: Db,
    state: Shared,
    start: Annotated[int, Query(ge=0, le=100_000)] = 0,
    end: Annotated[int | None, Query(ge=1, le=100_000)] = None,
    bins: Annotated[int, Query(ge=10, le=200)] = 120,
    shuffled: bool = False,
) -> Landscape:
    """The whole record as one surface, or the same picture with the parts shuffled."""
    parts = state.parts
    end = len(parts) if end is None else min(end, len(parts))
    if end - start < 10:
        raise errors.problem(422, "Choose at least 10 parts.")
    varying = [s for s in SIGNALS if parts[s].nunique() > 1]
    order = family_order(document(db, "families")["families"], varying)
    found = landscape(parts, order, start, end, bins, shuffled, state.settings.random_seed)
    return Landscape.model_validate(found)


@router.get("/capacity/{scored_by}", tags=["parts"])
def capacity(
    db: Db, scored_by: Annotated[str, Path(max_length=20, pattern=m.PLAIN_TEXT)]
) -> list[m.CapacityPoint]:
    """Failures found for each number of inspections, for one group of scored parts."""
    rows = db.scalars(
        select(t.Capacity).where(t.Capacity.scored_by == scored_by).order_by(t.Capacity.inspected)
    ).all()
    if not rows:
        raise errors.problem(404, f"No parts were scored by {scored_by!r}.")
    return [m.CapacityPoint.model_validate(row) for row in rows]
