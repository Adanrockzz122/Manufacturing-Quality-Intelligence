"""The virtual factory, the quality gym, the experiment loop and sealed forecasts.

Everything from the factory is Synthetic. Its truth is hidden until someone asks to see it.
"""

import secrets
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

import pandas as pd
from fastapi import APIRouter, Depends, Path, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from mqi.api import errors, people
from mqi.api import models as m
from mqi.api.deps import Db, computing
from mqi.api.plant import Monitors, _store
from mqi.db import tables as t
from mqi.factory import gym, loop, registry
from mqi.factory.process import SIGNALS, Fault, run
from mqi.plant.anything import Mapping, apply_mapping

router = APIRouter(prefix="/api", tags=["factory"])
Id = Annotated[int, Path(ge=1, le=2**31 - 1)]
FaultKind = Literal["heater", "wear", "sensor", "batch"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class FaultRequest(Strict):
    kind: FaultKind
    start: int = Field(ge=100, le=1450, description="The part from which it acts")
    size: float = Field(default=1, ge=0.25, le=3)


class FactoryRequest(Strict):
    faults: list[FaultRequest] = Field(max_length=4)


class FactoryRun(m.Response):
    id: int
    kind: Literal["factory", "gym"]
    synthetic: bool = True
    dataset: int | None
    created_at: datetime
    revealed_at: datetime | None
    state: dict[str, Any]


class Truth(m.Response):
    synthetic: bool
    parts: int
    faults: list[dict[str, Any]]
    causes_of_failure: list[str]
    maintenance_every: int
    batch_size: int


def _as_dataset(db: Db, monitor: Monitors, name: str, parts: pd.DataFrame) -> t.Dataset:
    mapping = Mapping("made", list(SIGNALS), "result", "fail", "part", ["oven", "batch"])
    table, notes = apply_mapping(parts.astype({"made": str}).astype(str), mapping)
    row = t.Dataset(
        name=name, origin="simulated", status="waiting", detail="", mapping=vars(mapping),
        notes=notes, late=0, repeated=0,
    )  # fmt: skip
    _store(row, table)
    db.add(row)
    db.flush()
    monitor.ask(row.id)
    return row


def _run(db: Db, run_id: int, kind: str) -> t.FactoryRun:
    row = db.get(t.FactoryRun, run_id)
    if row is None or row.kind != kind:
        raise errors.problem(404, f"There is no {'round' if kind == 'gym' else 'run'} {run_id}.")
    return row


def _public_run(row: t.FactoryRun) -> FactoryRun:
    return FactoryRun(
        id=row.id, kind=row.kind, dataset=row.dataset_id, created_at=row.created_at,  # type: ignore[arg-type]
        revealed_at=row.revealed_at, state=row.state,
    )  # fmt: skip


@router.post("/factory/runs", status_code=201, dependencies=[Depends(computing)])
def start_factory(
    db: Db, who: people.Writer, monitor: Monitors, request: FactoryRequest
) -> FactoryRun:
    """Run the virtual factory with the faults chosen, and monitor it like any other table."""
    seed = secrets.randbelow(2**31)
    faults = tuple(Fault(**f.model_dump()) for f in request.faults)
    parts, truth = run(seed, faults=faults)
    count = len(db.scalars(select(t.FactoryRun.id).where(t.FactoryRun.kind == "factory")).all())
    dataset = _as_dataset(db, monitor, f"Virtual factory {count + 1}", parts)
    row = t.FactoryRun(
        kind="factory", seed=seed, dataset_id=dataset.id, truth=truth,
        state={"faults_chosen": len(faults)}, by=who.name,
    )  # fmt: skip
    db.add(row)
    db.commit()
    return _public_run(row)


@router.get("/factory/runs")
def factory_runs(db: Db) -> list[FactoryRun]:
    """Runs and rounds, newest first. The truth is not included."""
    rows = db.scalars(select(t.FactoryRun).order_by(t.FactoryRun.id.desc()).limit(200))
    return [_public_run(r) for r in rows]


@router.post("/factory/runs/{run_id}/reveal")
def reveal(db: Db, who: people.Writer, run_id: Id) -> Truth:
    """What was really wrong. Once seen, it stays marked as seen."""
    del who
    row = _run(db, run_id, "factory")
    if row.revealed_at is None:
        row.revealed_at = datetime.now(UTC)
        db.commit()
    return Truth.model_validate(row.truth)


class Round(m.Response):
    id: int
    synthetic: bool = True
    dataset: int
    brief: str
    budget: int
    tests: list[dict[str, Any]]
    finished: bool


class GymTest(Strict):
    test: Literal["compare", "failure_rate"]
    signal: str | None = Field(default=None, pattern=r"^V\d{2}$")
    at: int | None = Field(default=None, ge=0, le=1500)
    start: int | None = Field(default=None, ge=0, le=1500)
    end: int | None = Field(default=None, ge=0, le=1500)


class GymAnswer(Strict):
    kind: FaultKind
    start: int = Field(ge=0, le=1500)
    signals: list[Annotated[str, Field(pattern=r"^V\d{2}$")]] = Field(max_length=30)
    confidence: float = Field(ge=0, le=1, description="How sure, that the kind is right")


class Scored(m.Response):
    score: dict[str, Any]
    truth: Truth


def _round(row: t.FactoryRun) -> Round:
    return Round(
        id=row.id, dataset=row.dataset_id or 0, brief=row.state["brief"], budget=gym.BUDGET,
        tests=row.state["tests"], finished="answer" in row.state,
    )  # fmt: skip


@router.post("/gym/rounds", status_code=201, dependencies=[Depends(computing)])
def start_round(db: Db, who: people.Writer, monitor: Monitors) -> Round:
    """A simulated process with one hidden fault, and a budget of tests to find it."""
    seed = secrets.randbelow(2**31)
    parts, truth = gym.new_round(seed)
    late = parts.iloc[1000:]
    rate = (late["result"] == "fail").mean()
    brief = (
        f"Of the last 500 parts, {rate:.0%} failed. Something may have gone wrong, or may not. "
        f"You have {gym.BUDGET} tests to spend. Say what happened, when, which signals it "
        "moved, and how sure you are."
    )
    count = len(db.scalars(select(t.FactoryRun.id).where(t.FactoryRun.kind == "gym")).all())
    dataset = _as_dataset(db, monitor, f"Gym round {count + 1}", parts)
    row = t.FactoryRun(
        kind="gym", seed=seed, dataset_id=dataset.id, truth=truth,
        state={"brief": brief, "tests": []}, by=who.name,
    )  # fmt: skip
    db.add(row)
    db.commit()
    return _round(row)


@router.get("/gym/rounds/{round_id}")
def get_round(db: Db, round_id: Id) -> Round:
    """A round, with the tests spent so far."""
    return _round(_run(db, round_id, "gym"))


@router.post("/gym/rounds/{round_id}/tests", dependencies=[Depends(computing)])
def spend_test(db: Db, who: people.Writer, round_id: Id, request: GymTest) -> Round:
    """Spend one test. Refused once the budget is spent or the round is over."""
    del who
    row = _run(db, round_id, "gym")
    if "answer" in row.state:
        raise errors.problem(409, "This round is over.")
    if len(row.state["tests"]) >= gym.BUDGET:
        raise errors.problem(409, "Every test has been spent. Give your answer.")
    parts, _ = gym.new_round(row.seed)
    try:
        if request.test == "compare":
            if request.signal is None or request.at is None:
                raise ValueError("Say which signal, and from which part.")
            found = gym.compare(parts, request.signal, request.at, seed=len(row.state["tests"]))
        else:
            if request.start is None or request.end is None:
                raise ValueError("Say from which part to which.")
            found = gym.failure_rate(parts, request.start, request.end)
    except ValueError as error:
        raise errors.problem(422, str(error)) from error
    row.state = row.state | {"tests": [*row.state["tests"], found]}
    db.commit()
    return _round(row)


@router.post("/gym/rounds/{round_id}/answer")
def answer_round(db: Db, who: people.Writer, round_id: Id, request: GymAnswer) -> Scored:
    """Give an answer, once, and see the truth and the score."""
    del who
    row = _run(db, round_id, "gym")
    if "answer" in row.state:
        raise errors.problem(409, "This round has been answered.")
    found = gym.score(row.truth, request.model_dump(), row.state["tests"])
    row.state = row.state | {"answer": request.model_dump(), "score": found}
    row.revealed_at = datetime.now(UTC)
    db.commit()
    return Scored(score=found, truth=Truth.model_validate(row.truth))


@router.get("/gym/rounds/{round_id}/answer")
def round_result(db: Db, round_id: Id) -> Scored:
    """The score and the truth of a round that has been answered."""
    row = _run(db, round_id, "gym")
    if "answer" not in row.state:
        raise errors.problem(404, "This round has not been answered.")
    return Scored(score=row.state["score"], truth=Truth.model_validate(row.truth))


class LoopRun(Strict):
    settings: list[Annotated[float, Field(ge=-1, le=1)]] = Field(min_length=2, max_length=5)
    response: float


class LoopRequest(Strict):
    names: list[Annotated[str, Field(min_length=1, max_length=40)]] = Field(
        min_length=2, max_length=5
    )
    runs: list[LoopRun] = Field(max_length=200)
    precision: float = Field(gt=0, le=10, description="Effects smaller than this do not matter")


class LoopEffect(m.Response):
    name: str
    effect: float
    low: float
    high: float
    settled: bool


class Proposal(m.Response):
    settings: list[float] = Field(description="Coded: -1 is your low limit, +1 your high one")
    worth: float = Field(description="How much it would shrink the uncertainty of the effects")


class LoopState(m.Response):
    synthetic: bool
    runs: int
    effects: list[LoopEffect]
    settled: bool
    proposals: list[Proposal]


class LoopTrial(Strict):
    seed: int = Field(ge=0, le=2**31)
    settings: list[Annotated[float, Field(ge=-1, le=1)]] = Field(min_length=2, max_length=5)
    run: int = Field(ge=0, le=1000)


@router.post("/loop/step", dependencies=[Depends(computing)])
def loop_step(request: LoopRequest) -> LoopState:
    """What is believed, three trials worth running next, and whether to stop."""
    if any(len(r.settings) != len(request.names) for r in request.runs):
        raise errors.problem(422, "Every run needs one setting for each factor.")
    found = loop.step(request.names, [r.model_dump() for r in request.runs], request.precision)
    return LoopState.model_validate(found)


@router.post("/loop/trial")
def loop_trial(request: LoopTrial) -> float:
    """Run one trial on the simulated process. Synthetic: no real setting is ever touched."""
    return loop.respond(request.seed, request.settings, request.run)


@router.get("/loop/truth")
def loop_truth(
    seed: Annotated[int, Query(ge=0, le=2**31)], factors: Annotated[int, Query(ge=2, le=5)]
) -> list[float]:
    """The hidden effects from low to high, main effects only, to compare at the end."""
    return [2 * float(v) for v in loop.truth(seed, factors)[1 : 1 + factors]]


class ForecastRequest(Strict):
    about: str = Field(min_length=1, max_length=200, pattern=m.PLAIN_TEXT)
    statement: str = Field(min_length=1, max_length=500, pattern=m.PLAIN_TEXT)
    probability: float = Field(gt=0, lt=1)
    baseline: float = Field(gt=0, lt=1, description="What one would say without the forecaster")
    settles_by: str = Field(max_length=40, pattern=m.PLAIN_TEXT)


class OutcomeRequest(Strict):
    happened: bool


class SealedForecast(m.Response):
    id: int
    about: str
    statement: str
    probability: float
    baseline: float
    settles_by: str
    by: str
    made_at: datetime
    hash: str
    previous: str
    happened: bool | None
    settled_at: datetime | None
    evidence: float | None = Field(description="The e-value once this forecast was settled")


class Register(m.Response):
    forecasts: list[SealedForecast]
    intact: bool
    broken_at: int | None
    evidence: float
    verdict: str
    act_at: float


@router.get("/forecasts")
def forecasts(db: Db) -> Register:
    """Sealed forecasts in order, whether the chain is intact, and the evidence so far."""
    rows = db.scalars(select(t.Forecast).order_by(t.Forecast.id)).all()
    outcomes = {o.forecast_id: o for o in db.scalars(select(t.ForecastOutcome))}
    chain = [{"previous": r.previous, "sealed": r.sealed, "hash": r.hash} for r in rows]
    broken = registry.intact(chain)
    settled = sorted((o.at, r.id, r.sealed) for r in rows if (o := outcomes.get(r.id)) is not None)
    path = registry.evidence(
        [(s["probability"], s["baseline"], outcomes[i].happened) for _, i, s in settled]
    )
    after = {i: v for (_, i, _), v in zip(settled, path, strict=True)}
    value = path[-1] if path else 1.0
    return Register(
        forecasts=[
            SealedForecast(
                id=r.id,
                **r.sealed,
                by=r.by,
                made_at=r.made_at,
                hash=r.hash,
                previous=r.previous,
                happened=outcomes[r.id].happened if r.id in outcomes else None,
                settled_at=outcomes[r.id].at if r.id in outcomes else None,
                evidence=after.get(r.id),
            )
            for r in rows
        ],
        intact=broken is None,
        broken_at=broken,
        evidence=value,
        verdict=registry.verdict(value),
        act_at=registry.ACT,
    )


@router.post("/forecasts", status_code=201)
def seal_forecast(db: Db, who: people.Writer, request: ForecastRequest) -> SealedForecast:
    """Seal a forecast before its outcome exists. It can never be changed."""
    last = db.scalars(select(t.Forecast).order_by(t.Forecast.id.desc()).limit(1)).first()
    previous = last.hash if last else ""
    sealed = request.model_dump()
    row = t.Forecast(
        sealed=sealed, previous=previous, hash=registry.seal(previous, sealed), by=who.name
    )
    db.add(row)
    db.commit()
    return SealedForecast(
        id=row.id, **sealed, by=row.by, made_at=row.made_at, hash=row.hash, previous=previous,
        happened=None, settled_at=None, evidence=None,
    )  # fmt: skip


@router.post("/forecasts/{forecast_id}/outcome", status_code=201)
def settle(db: Db, who: people.Writer, forecast_id: Id, request: OutcomeRequest) -> Register:
    """Record what happened, once."""
    if db.get(t.Forecast, forecast_id) is None:
        raise errors.problem(404, f"There is no forecast {forecast_id}.")
    if db.get(t.ForecastOutcome, forecast_id) is not None:
        raise errors.problem(409, "This forecast has been settled.")
    db.add(t.ForecastOutcome(forecast_id=forecast_id, happened=request.happened, by=who.name))
    db.commit()
    return forecasts(db)
