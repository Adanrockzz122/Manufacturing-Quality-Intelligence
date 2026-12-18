"""Routes for other data, other lines and the plant tools that need more than SECOM has."""

import io
import os
import subprocess
import sys
import threading
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, Body, Depends, Path, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from mqi.analytics.detectors import examine, installed
from mqi.api import errors, people
from mqi.api import models as m
from mqi.api.deps import Db, Shared, State, computing, document, get_state
from mqi.config import Settings
from mqi.db import tables as t
from mqi.plant import capability, causal, experiments, fleet, gauge
from mqi.plant.anything import Mapping, TableError, apply_mapping, describe_columns, read_csv
from mqi.plant.simulated import simulated_line

router = APIRouter(prefix="/api", tags=["plant"])
DatasetId = Annotated[int, Path(ge=1, le=2**31 - 1)]
Name = Annotated[str, Field(min_length=1, max_length=120, pattern=m.PLAIN_TEXT)]
Column = Annotated[str, Field(min_length=1, max_length=200, pattern=m.PLAIN_TEXT)]
# Monitoring is worked out again after this many new parts.
EVERY = 98
CSV_LIMIT = 25_000_000


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ColumnGuess(m.Response):
    name: str
    kind: Literal["number", "time", "text", "empty"]
    distinct: int
    empty: float
    examples: list[str]


class Preview(m.Response):
    rows: int
    columns: list[ColumnGuess]


class MappingRequest(Strict):
    time: Column
    signals: list[Column] = Field(min_length=1, max_length=1000)
    result: Column | None = None
    failed_value: Annotated[str, Field(max_length=200, pattern=m.PLAIN_TEXT)] | None = None
    part: Column | None = None
    traces: list[Column] = Field(default=[], max_length=10)


class DatasetRequest(Strict):
    name: Name
    csv: str = Field(max_length=CSV_LIMIT)
    mapping: MappingRequest


class Dataset(m.Response):
    id: int
    name: str
    origin: Literal["upload", "simulated", "live"]
    status: Literal["waiting", "working", "ready", "failed"]
    detail: str
    parts: int
    signals: int
    notes: list[str]
    received_at: datetime | None
    late: int
    repeated: int
    created_at: datetime


class DatasetResult(Dataset):
    result: dict[str, Any] | None = Field(description="The same shape for every table")


class Reading(Strict):
    time: datetime
    readings: dict[Column, float | None] = Field(max_length=1000, alias="values")
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    result: Annotated[str, Field(max_length=200, pattern=m.PLAIN_TEXT)] | None = None
    name: Annotated[str, Field(max_length=200, pattern=m.PLAIN_TEXT)] | None = None


class Intake(m.Response):
    accepted: int
    repeated: int
    late: int
    parts: int


class SignalSeries(m.Response):
    signal: str
    points: list[tuple[int, datetime, float]]


class Factor(Strict):
    name: Name
    low: float
    high: float


class PlanRequest(Strict):
    factors: list[Factor] = Field(min_length=2, max_length=7)
    design: Literal["full", "half", "quarter", "screening", "response"] = "full"
    repeats: int = Field(default=1, ge=1, le=10)
    centres: int = Field(default=0, ge=0, le=10)
    blocks: int = Field(default=1, ge=1, le=10)
    effect: float = Field(default=1, gt=0, le=10, description="In spreads of the noise")
    seed: int = Field(default=0, ge=0, le=10_000)


class Run(m.Response):
    run: int
    block: int
    settings: list[float]


class RunSheet(m.Response):
    runs: list[Run]
    resolution: int | None = Field(description="None means that nothing is mixed up")
    mixed_up: list[list[str]]
    chance: float = Field(description="Of finding a change of the given size in one factor")


class EffectsRequest(Strict):
    names: list[Name] = Field(min_length=1, max_length=7)
    settings: list[list[float]] = Field(min_length=4, max_length=512)
    response: list[float] = Field(min_length=4, max_length=512)


class Effect(m.Response):
    name: str
    effect: float
    low: float
    high: float


class GaugeRequest(Strict):
    """Readings by part, then operator, then repeat."""

    readings: list[list[list[float]]] = Field(min_length=5, max_length=100)


class Share(m.Response):
    source: Literal["gauge", "equipment", "operators", "parts"]
    share: float
    low: float
    high: float


class GaugeStudy(m.Response):
    shares: list[Share]
    groups: int = Field(description="Groups of parts the gauge can tell apart")
    p_interaction: float
    repeatability: float
    operator: float
    interaction: float
    part: float


class CapabilityRequest(Strict):
    values: list[float] = Field(min_length=50, max_length=50_000)
    lower: float | None = None
    upper: float | None = None


class Capability(m.Response):
    readings: int
    steady: bool
    reasons: list[str]
    index: float | None
    low: float | None
    high: float | None
    outside: int
    middle: float
    bell_shaped: bool


class Line(m.Response):
    id: int
    name: str
    simulated: bool
    parts: int
    failures: int
    rate: float
    shrunken: float
    low: float
    high: float
    own_weight: float
    latest_shifted: int | None
    latest_expected: m.Interval | None


class SharedEvent(m.Response):
    date: datetime
    lines: list[str]
    shared: bool


class PrivateSummary(m.Response):
    """What one line could pass on without revealing any single part."""

    name: str
    parts: float
    failures: float
    rate: float
    noise: float


class Fleet(m.Response):
    lines: list[Line]
    overall: float
    events: list[SharedEvent]
    budget: float
    private: list[PrivateSummary]


def settings_for_child(settings: Settings) -> dict[str, str]:
    """The same database and folders for a process of our own, whatever the environment says."""
    found = {
        "MQI_DATA_DIR": str(settings.data_dir),
        "MQI_ARTIFACTS_DIR": str(settings.artifacts_dir),
        "MQI_DB_HOST": settings.db_host,
        "MQI_DB_PORT": str(settings.db_port),
        "MQI_DB_NAME": settings.db_name,
        "MQI_DB_USER": settings.db_user,
        "MQI_RANDOM_SEED": str(settings.random_seed),
    }
    if settings.db_password is not None:
        found["MQI_DB_PASSWORD"] = settings.db_password.get_secret_value()
    if settings.db_password_file is not None:
        found["MQI_DB_PASSWORD_FILE"] = str(settings.db_password_file)
    return found


class Monitor:
    """Works out one table at a time, in a process of its own."""

    def __init__(self, state: State) -> None:
        self.state = state
        self.waiting: list[int] = []
        self.lock = threading.Lock()
        self.busy = False

    def ask(self, dataset: int) -> None:
        with self.lock:
            if dataset not in self.waiting:
                self.waiting.append(dataset)
            if self.busy:
                return
            self.busy = True
        threading.Thread(target=self._work, daemon=True).start()

    def _work(self) -> None:
        while True:
            with self.lock:
                if not self.waiting:
                    self.busy = False
                    return
                dataset = self.waiting.pop(0)
            subprocess.run(
                [sys.executable, "-m", "mqi.start.monitor_table", str(dataset)],
                check=False,
                capture_output=True,
                env=os.environ | settings_for_child(self.state.settings),
            )


def monitor_of(state: State) -> Monitor:
    found = getattr(state, "_monitor", None)
    if found is None:
        found = Monitor(state)
        state._monitor = found  # type: ignore[attr-defined]
    return found


def _monitor(request: Request) -> Monitor:
    return monitor_of(get_state(request))


Monitors = Annotated[Monitor, Depends(_monitor)]


def _dataset(db: Session, dataset: int) -> t.Dataset:
    row = db.get(t.Dataset, dataset)
    if row is None:
        raise errors.problem(404, f"There is no table {dataset}.")
    return row


def _public(row: t.Dataset) -> dict[str, Any]:
    return {
        "id": row.id, "name": row.name, "origin": row.origin, "status": row.status,
        "detail": row.detail, "parts": row.parts, "signals": len(row.mapping["signals"]),
        "notes": row.notes, "received_at": row.received_at, "late": row.late,
        "repeated": row.repeated, "created_at": row.created_at,
    }  # fmt: skip


def _store(row: t.Dataset, parts: pd.DataFrame) -> None:
    buffer = io.BytesIO()
    parts.to_parquet(buffer, index=False)
    row.table = buffer.getvalue()
    row.parts = len(parts)


@router.post("/datasets/preview", dependencies=[Depends(computing)])
def preview(csv: Annotated[str, Body(embed=True, max_length=CSV_LIMIT)]) -> Preview:
    """What the columns of a table look like, before anything is kept."""
    try:
        table = read_csv(csv)
    except TableError as error:
        raise errors.problem(422, str(error)) from error
    return Preview(
        rows=len(table), columns=[ColumnGuess.model_validate(c) for c in describe_columns(table)]
    )


@router.post("/datasets", status_code=201, dependencies=[Depends(computing)])
def add_dataset(db: Db, who: people.Writer, monitor: Monitors, request: DatasetRequest) -> Dataset:
    """Keep a table, and start working out its monitoring. Nothing leaves this computer."""
    try:
        table = read_csv(request.csv)
        parts, notes = apply_mapping(table, Mapping(**request.mapping.model_dump()))
    except TableError as error:
        raise errors.problem(422, str(error)) from error
    del who
    row = t.Dataset(
        name=request.name, origin="upload", status="waiting", detail="",
        mapping=request.mapping.model_dump(), notes=notes, late=0, repeated=0,
    )  # fmt: skip
    _store(row, parts)
    db.add(row)
    db.commit()
    monitor.ask(row.id)
    return Dataset.model_validate(_public(row))


@router.post("/datasets/simulated", status_code=201)
def add_simulated(
    db: Db,
    who: people.Writer,
    monitor: Monitors,
    lines: Annotated[int, Query(ge=1, le=5)] = 3,
) -> list[Dataset]:
    """Made-up lines that share one change, for the screens that need several lines."""
    del who
    made = []
    for number in range(1, lines + 1):
        table = simulated_line(number, shared_event=700 if number != 2 else 760)
        signals = [
            str(c) for c in table if c not in ("part", "made", "press", "crew", "batch", "result")
        ]
        mapping = Mapping("made", signals, "result", "scrap", "part", ["press", "crew", "batch"])
        parts, notes = apply_mapping(table.astype({"made": str}).astype(str), mapping)
        row = t.Dataset(
            name=f"Simulated line {number}", origin="simulated", status="waiting", detail="",
            mapping=vars(mapping), notes=notes, late=0, repeated=0,
        )  # fmt: skip
        _store(row, parts)
        db.add(row)
        made.append(row)
    db.commit()
    for row in made:
        monitor.ask(row.id)
    return [Dataset.model_validate(_public(row)) for row in made]


@router.post("/datasets/live", status_code=201)
def add_live(db: Db, who: people.Writer, request: MappingRequest, name: Name) -> Dataset:
    """A table that grows as parts arrive. The mapping names the readings that will be sent."""
    del who
    row = t.Dataset(
        name=name, origin="live", status="waiting", detail="Waiting for the first parts.",
        mapping=request.model_dump(), notes=[], late=0, repeated=0,
    )  # fmt: skip
    _store(row, pd.DataFrame())
    db.add(row)
    db.commit()
    return Dataset.model_validate(_public(row))


@router.post("/datasets/{dataset}/parts")
def receive(
    db: Db,
    monitor: Monitors,
    dataset: DatasetId,
    readings: Annotated[list[Reading], Body(min_length=1, max_length=500)],
) -> Intake:
    """Parts as they are made. Repeats are dropped and late ones are put in their place."""
    row = _dataset(db, dataset)
    if row.origin != "live":
        raise errors.problem(409, "Only a live table takes new parts.")
    mapping = row.mapping
    known = set(mapping["signals"])
    unknown = sorted({k for r in readings for k in r.readings} - known)
    if unknown:
        raise errors.problem(422, f"These readings were not named: {', '.join(unknown[:5])}.")
    old = pd.read_parquet(io.BytesIO(row.table)) if row.parts else pd.DataFrame()
    names = set(old["name"]) if row.parts else set()
    last = old["tested_at"].max() if row.parts else None
    fresh, repeated, late = [], 0, 0
    for r in readings:
        name = r.name or f"{r.time.isoformat()}"
        if name in names:
            repeated += 1
            continue
        names.add(name)
        when = r.time.astimezone(UTC).replace(tzinfo=None)
        late += last is not None and when < last
        fresh.append(
            {"name": name, "tested_at": when, "failed": r.result == mapping["failed_value"]}
            | {s: r.readings.get(s) for s in mapping["signals"]}
        )
    if fresh:
        new = pd.DataFrame(fresh).astype(dict.fromkeys(mapping["signals"], float))
        new["tested_at"] = new["tested_at"].astype("datetime64[us]")
        every = pd.concat([old, new], ignore_index=True) if row.parts else new
        every = every.sort_values("tested_at", kind="stable").reset_index(drop=True)
        every["part_id"] = np.arange(1, len(every) + 1)
        before = row.parts
        _store(row, every)
        if row.parts >= 200 and (before < 200 or row.parts // EVERY > before // EVERY):
            row.status, row.detail = "waiting", "New parts arrived."
            db.commit()
            monitor.ask(row.id)
    row.received_at = datetime.now(UTC)
    row.late += int(late)
    row.repeated += repeated
    db.commit()
    return Intake(accepted=len(fresh), repeated=repeated, late=int(late), parts=row.parts)


@router.get("/datasets")
def datasets(db: Db) -> list[Dataset]:
    """Every table kept here, newest first."""
    rows = db.scalars(select(t.Dataset).order_by(t.Dataset.id.desc()))
    return [Dataset.model_validate(_public(row)) for row in rows]


@router.get("/datasets/{dataset}")
def dataset_result(db: Db, dataset: DatasetId) -> DatasetResult:
    """One table, with its monitoring once that is worked out."""
    row = _dataset(db, dataset)
    return DatasetResult.model_validate(_public(row) | {"result": row.result})


@router.post("/datasets/{dataset}/again", status_code=202)
def work_again(db: Db, who: people.Writer, monitor: Monitors, dataset: DatasetId) -> Dataset:
    """Work the monitoring out again, for example after the product was restarted."""
    del who
    row = _dataset(db, dataset)
    row.status, row.detail = "waiting", ""
    db.commit()
    monitor.ask(row.id)
    return Dataset.model_validate(_public(row))


@router.delete("/datasets/{dataset}", status_code=204)
def remove_dataset(db: Db, who: people.Writer, dataset: DatasetId) -> None:
    """Delete a table for good. It is only a copy: the original file is wherever it came from."""
    del who
    db.delete(_dataset(db, dataset))
    db.commit()


@router.get("/datasets/{dataset}/signals/{signal}")
def dataset_signal(
    db: Db, dataset: DatasetId, signal: Annotated[str, Path(max_length=200)]
) -> SignalSeries:
    """Every reading of one signal, in time order."""
    row = _dataset(db, dataset)
    if signal not in row.mapping["signals"] or not row.parts:
        raise errors.problem(404, f"Table {dataset} has no signal {signal!r}.")
    parts = pd.read_parquet(io.BytesIO(row.table), columns=["part_id", "tested_at", signal])
    kept = parts.dropna()
    return SignalSeries(
        signal=signal,
        points=list(
            zip(
                kept["part_id"].tolist(), kept["tested_at"].tolist(), kept[signal].tolist(),
                strict=True,
            )
        ),
    )  # fmt: skip


@router.get("/fleet")
def line_fleet(db: Db, budget: Annotated[float, Query(gt=0, le=10)] = 1) -> Fleet:
    """Every line with results, side by side, and what each could share in private."""
    rows: list[tuple[t.Dataset, dict[str, Any]]] = [
        (r, r.result)
        for r in db.scalars(select(t.Dataset).where(t.Dataset.status == "ready"))
        if r.result and r.result.get("has_results")
    ]
    if not rows:
        return Fleet(lines=[], overall=0, events=[], budget=budget, private=[])
    failures = np.array([sum(p["failures"] for p in result["periods"]) for _, result in rows])
    parts = np.array([result["parts"] for _, result in rows])
    shrunk = fleet.shrunken_rates(failures, parts)
    rng = np.random.default_rng()
    lines = []
    for i, (row, result) in enumerate(rows):
        latest = result["shifts"][-1] if result["shifts"] else None
        expected = latest and latest["expected"]
        lines.append(
            Line(
                id=row.id, name=row.name, simulated=row.origin == "simulated",
                parts=int(parts[i]), failures=int(failures[i]), rate=failures[i] / parts[i],
                shrunken=shrunk["rates"][i], low=shrunk["low"][i], high=shrunk["high"][i],
                own_weight=shrunk["own_weight"][i],
                latest_shifted=latest["shifted"] if latest else None,
                latest_expected=m.Interval(**expected) if expected else None,
            )
        )  # fmt: skip
    return Fleet(
        lines=lines,
        overall=shrunk["overall"],
        events=[
            SharedEvent.model_validate(e)
            for e in fleet.shared_events({r.name: result["events"] for r, result in rows})
        ],
        budget=budget,
        private=[
            PrivateSummary(name=row.name, **fleet.private_summary(int(f), int(n), budget, rng))
            for (row, _), f, n in zip(rows, failures, parts, strict=True)
        ],
    )


@router.post("/experiments/plan")
def plan_experiment(request: PlanRequest) -> RunSheet:
    """A run sheet in random order, and what the design can and cannot separate."""
    factors = [f.model_dump() for f in request.factors]
    if any(f["low"] >= f["high"] for f in factors):
        raise errors.problem(422, "Each factor's low setting must lie below its high one.")
    try:
        found = experiments.plan(
            factors, request.design, request.repeats, request.centres, request.blocks,
            request.effect, request.seed,
        )  # fmt: skip
    except ValueError as error:
        raise errors.problem(422, f"{str(error).capitalize()}.") from error
    return RunSheet.model_validate(found)


@router.post("/experiments/effects")
def experiment_effects(request: EffectsRequest) -> list[Effect]:
    """What each factor did, from the responses of a finished trial."""
    settings, response = np.array(request.settings), np.array(request.response)
    if settings.shape != (len(response), len(request.names)):
        raise errors.problem(422, "Give one response and one setting of every factor for each run.")
    try:
        found = experiments.effects(settings, response, list(request.names))
    except ValueError as error:
        raise errors.problem(422, f"{str(error).capitalize()}.") from error
    return [Effect.model_validate(e) for e in found]


@router.post("/gauge-study", dependencies=[Depends(computing)])
def gauge_study(request: GaugeRequest) -> GaugeStudy:
    """How much of the spread is the measuring, from a crossed study."""
    try:
        readings = np.array(request.readings, dtype=float)
        return GaugeStudy.model_validate(gauge.study(readings))
    except ValueError as error:
        message = str(error)
        if "inhomogeneous" in message:
            message = "every operator must measure every part the same number of times"
        raise errors.problem(422, f"{message.capitalize()}.") from error


@router.post("/capability", dependencies=[Depends(computing)])
def process_capability(request: CapabilityRequest) -> Capability:
    """Room between the process and the limits you give. Refused while it is not steady."""
    try:
        found = capability.capability(np.array(request.values), request.lower, request.upper)
    except ValueError as error:
        raise errors.problem(422, f"{str(error).capitalize()}.") from error
    return Capability.model_validate(found)


class Kept(m.Response):
    strictness: float
    kept: int
    dropped: int
    follows: float | None = Field(description="Median rank correlation with the stand-in, later")
    follows_low: float | None = Field(description="The tenth of dropped signals that follow least")
    changes: int = Field(description="Dated changes of the dropped signals")
    caught: int = Field(description="Of those, how many the stand-in shows within 28 parts")


class Reduction(m.Response):
    signals: int
    constant: int
    varying: int
    earlier_parts: int
    rows: list[Kept]


class Method(m.Response):
    name: str
    source: str = Field(description="Built in, or the package it came from")
    examined: bool
    false_alarms: float | None
    found: float | None = Field(description="Share of planted faults found, over every case")
    found_in_use: float | None = Field(description="The same for the method in use")


@router.get("/reduction")
def measure_less(db: Db) -> Reduction:
    """How many signals could be dropped, and what would be lost."""
    return Reduction.model_validate(document(db, "reduction"))


def _summary(name: str, source: str, exam: dict[str, Any] | None) -> Method:
    if exam is None:
        return Method(name=name, source=source, examined=False, false_alarms=None, found=None,
                      found_in_use=None)  # fmt: skip
    found = {
        method: float(np.mean([r["found"] for r in exam["results"] if r["detector"] == method]))
        for method in ("Examined", "Stability index")
    }
    alarms = next(a["rate"] for a in exam["false_alarms"] if a["detector"] == "Examined")
    return Method(
        name=name, source=source, examined=True, false_alarms=alarms,
        found=found["Examined"], found_in_use=found["Stability index"],
    )  # fmt: skip


class CausalEdge(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(min_length=1, max_length=60, pattern=m.PLAIN_TEXT)
    target: str = Field(min_length=1, max_length=60, pattern=m.PLAIN_TEXT)


class CausalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    edges: list[CausalEdge] = Field(min_length=1, max_length=40)
    cause: str = Field(min_length=1, max_length=60)
    effect: str = Field(min_length=1, max_length=60)
    recorded: list[str] = Field(max_length=40, description="Conditions that are recorded")


class Readiness(m.Response):
    assumptions: bool = Field(description="Always true: the diagram is a person's assumptions")
    backdoor_paths: list[str]
    adjust_for: list[str] | None
    do_not_adjust_for: list[str]
    must_record: list[str]
    answerable_from_records: bool
    verdict: str
    rivals: list[str]


@router.post("/causal-readiness")
def causal_readiness(request: CausalRequest) -> Readiness:
    """What would be needed to support a suspected cause, if the diagram drawn is right."""
    try:
        found = causal.readiness(
            [(e.source, e.target) for e in request.edges],
            request.cause,
            request.effect,
            set(request.recorded),
        )
    except causal.DiagramError as error:
        raise errors.problem(422, str(error)) from error
    return Readiness.model_validate(found)


@router.get("/methods")
def methods(state: Shared) -> list[Method]:
    """Every method that can judge a shift, built in or added, and how each was examined.

    Examinations are kept until the product restarts.
    """
    exams: dict[str, dict[str, Any]] = getattr(state, "exams", {})
    return [_summary(name, source, exams.get(name)) for name, (_, source) in installed().items()]


@router.post("/methods/{name}/exam", dependencies=[Depends(computing)])
def examine_method(db: Db, state: Shared, name: Annotated[str, Path(max_length=100)]) -> Method:
    """Plant faults in real signals and see how often this method finds them. Takes a minute."""
    found = installed().get(name)
    if found is None:
        raise errors.problem(404, f"There is no method called {name!r}.")
    families = document(db, "families")["families"]
    signals = {
        f["representative"]: state.parts[f["representative"]].to_numpy(dtype=float)
        for f in families
    }
    usable = {s: v for s, v in signals.items() if np.isfinite(v).sum() >= 800}
    exam = examine(found[0], usable, state.settings.random_seed)
    if not hasattr(state, "exams"):
        state.exams = {}  # type: ignore[attr-defined]
    state.exams[name] = exam  # type: ignore[attr-defined]
    return _summary(name, found[1], exam)


__all__ = ["router"]
