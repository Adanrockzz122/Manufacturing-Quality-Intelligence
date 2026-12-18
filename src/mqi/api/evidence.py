"""Routes about how far findings can be trusted, and for challenging them."""

from datetime import datetime
from functools import lru_cache
from typing import Annotated, Any, Literal

import numpy as np
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from mqi.analytics import faults
from mqi.analytics.lesson import lesson
from mqi.analytics.power import auc_error, chance_to_confirm, failures_needed
from mqi.api import errors, jobs
from mqi.api import models as m
from mqi.api.deps import Db, Shared, SignalName, computing, document
from mqi.db import tables as t

router = APIRouter(prefix="/api", tags=["evidence"])
SEEDS = Query(ge=0, le=10_000)


class Claim(m.Response):
    id: str
    claim: str
    test: str
    result: str
    status: Literal["held", "failed", "unclear", "explored"] = Field(
        description="Explored means it was noticed in the data, not predicted beforehand"
    )
    planned: str | None = Field(description="The commit that fixed the test before it was run")
    record: str | None
    consequence: str
    screen: str


class Ledger(m.Response):
    claims: list[Claim]


class ChallengeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    signal: str = Field(pattern=r"^S\d{3}$")
    claim: Literal["differs", "shifted"]
    period: int | None = Field(default=None, ge=1, le=1000)


class Question(m.Response):
    question: str
    reading: Literal["holds", "fails", "unclear"]
    answer: str


class Verdict(m.Response):
    claim: str
    verdict: str
    survived: bool
    answers: list[Question]


class PowerPoint(m.Response):
    failures: int
    chance: float


class Power(m.Response):
    auc: float
    failure_rate: float
    failures_needed: int
    parts_needed: int
    margin: float = Field(description="Half the width of the 95% interval with that many failures")
    curve: list[PowerPoint]
    holdout_failures: int
    holdout_chance: float = Field(description="What the published final test could have confirmed")


class Safeguard(m.Response):
    safeguard: Literal["none", "tries", "calendar"]
    found: int
    of: int


class SecondLook(m.Response):
    signal: str
    before: float
    after: float


class Lesson(m.Response):
    """Made from random numbers. Nothing here describes SECOM."""

    seed: int
    searching: list[Safeguard]
    later: SecondLook
    chosen_outside: float
    chosen_inside: float
    peeked: list[float]
    first_look: float


class FalseAlarms(m.Response):
    detector: str
    rate: float
    low: float
    high: float


class LeagueRow(m.Response):
    detector: str
    fault: str
    size: float
    parts: int
    found: float
    low: float
    high: float


class League(m.Response):
    trials: int
    rate: float
    reference: int
    signals: int
    faults: dict[str, str]
    false_alarms: list[FalseAlarms]
    results: list[LeagueRow]


class PlantedFault(m.Response):
    """Semi-synthetic: real runs of one signal in a random order, with a planted change."""

    signal: str
    values: list[float]
    planted_at: int
    found_at: int | None = Field(description="Empty if the strongest change could be chance")
    strongest_at: int
    p: float


class WholePoint(m.Response):
    part: int
    date: datetime
    fixed: float = Field(description="Distance from the first parts, as a multiple of the limit")
    moving: float | None = Field(description="The same against the parts just before")


class FamilyShare(m.Response):
    signal: str
    share: float


class FurthestPart(m.Response):
    part: int
    date: datetime
    distance: float
    families: list[FamilyShare]


class FalseAlarmCheck(m.Response):
    textbook: float
    honest: float


class WholeProcess(m.Response):
    families: int
    reference: int
    rate: float
    false_alarms: FalseAlarmCheck
    points: list[WholePoint]
    furthest: list[FurthestPart]


class Reproduction(m.Response):
    name: str
    title: str
    about: str
    state: Literal["idle", "waiting", "running", "matches", "differs", "failed"]
    detail: str


class DeclinedPart(m.Response):
    part: int
    distance: float = Field(description="Unlike the training parts, as a multiple of the limit")
    declined: bool


class DeclinedGroup(m.Response):
    scored_by: str
    parts: int
    declined: int
    failures_declined: int | None = Field(
        description="Empty for the holdout, whose results are not read"
    )
    failures_accepted: int | None


class Decline(m.Response):
    rate: float = Field(description="Share of parts like the training ones declined by chance")
    groups: list[DeclinedGroup]
    parts: list[DeclinedPart]


class Range(m.Response):
    signal: str
    low: float = Field(description="The lowest 1% of readings over the record")
    high: float = Field(description="The highest 1%")


class Measured(m.Response):
    value: float
    low: float
    high: float


class Adapted(m.Response):
    policy: Literal["never", "every block", "recent only"]
    auc: Measured = Field(description="ROC-AUC within blocks, with a 95% interval")
    found: Measured = Field(description="Share of failures in the riskiest 20%")
    against_never: Measured = Field(description="Difference in ROC-AUC from never refitting")


class Adaptation(m.Response):
    blocks: int
    parts: int
    failures: int
    recent: int = Field(description="Parts the recent-only policy learns from")
    policies: list[Adapted]


class RankRange(m.Response):
    part: int
    rank_low: int = Field(description="5th percentile of the rank over refits")
    rank_middle: int
    rank_high: int = Field(description="95th percentile")
    risk_low: float
    risk_high: float


class Uncertainty(m.Response):
    refits: int
    parts: list[RankRange]


@router.get("/adaptation")
def adaptation(db: Db) -> Adaptation:
    """Would refitting have coped better with the changing process? Development parts only."""
    return Adaptation.model_validate(document(db, "adaptation"))


@router.get("/uncertainty")
def uncertainty(db: Db) -> Uncertainty:
    """Where each holdout part would rank had the model been fitted on other development parts."""
    return Uncertainty.model_validate(document(db, "uncertainty"))


@router.get("/decline")
def decline(db: Db) -> Decline:
    """Scored parts that are unlike anything their model learned from."""
    return Decline.model_validate(document(db, "decline"))


@router.get("/ranges")
def ranges(
    state: Shared, signals: Annotated[str, Query(max_length=600, pattern=r"^S\d{3}(,S\d{3})*$")]
) -> list[Range]:
    """Where most readings of these signals lie, to keep a what-if within the real world."""
    names = signals.split(",")[:50]
    unknown = [s for s in names if s not in state.parts]
    if unknown:
        raise errors.problem(404, f"There is no signal {unknown[0]}.")
    low, high = (state.parts[names].quantile(q) for q in (0.01, 0.99))
    return [
        Range(signal=s, low=float(low[s]), high=float(high[s]))
        for s in names
        if np.isfinite(low[s])
    ]


@router.get("/ledger")
def ledger(db: Db) -> Ledger:
    """Every claim the project made, with its test and whether it held."""
    return Ledger.model_validate(document(db, "ledger"))


@router.post("/challenge", dependencies=[Depends(computing)])
def challenge(state: Shared, request: ChallengeRequest) -> Verdict:
    """Ask a claim the questions that most false findings fail."""
    sceptic = state.sceptic
    if request.signal not in sceptic.signals:
        raise errors.problem(404, f"There is no signal {request.signal}.")
    try:
        if request.claim == "differs":
            found = sceptic.differs_in_failures(request.signal)
        else:
            found = sceptic.shifted(request.signal, request.period or 0)
    except ValueError as error:
        raise errors.problem(422, f"This claim cannot be examined: {error}.") from error
    return Verdict.model_validate(found.as_dict())


@router.get("/power")
def power(
    db: Db,
    auc: Annotated[float, Query(gt=0.5, lt=1)] = 0.6,
    failure_rate: Annotated[float, Query(gt=0, lt=1)] = 0.066,
    likeness: Annotated[float, Query(ge=1, le=10, description="Design effect")] = 1,
) -> Power:
    """How many failures would settle whether parts can be ranked this well."""
    try:
        needed = failures_needed(auc, failure_rate, effect=likeness)
    except ValueError as error:
        raise errors.problem(422, f"This cannot be planned: {error}.") from error
    holdout = select(t.ModelHealth.failures).where(t.ModelHealth.scored_by == "holdout")
    failures = int(db.scalar(holdout) or 0)
    top = max(needed * 2, 60)
    worth = needed / likeness
    return Power(
        auc=auc,
        failure_rate=failure_rate,
        failures_needed=needed,
        parts_needed=round(needed / failure_rate),
        margin=1.96 * auc_error(auc, worth, worth * (1 - failure_rate) / failure_rate),
        curve=[
            PowerPoint(failures=n, chance=chance_to_confirm(auc, n, failure_rate, likeness))
            for n in sorted({max(2, round(top * i / 40)) for i in range(1, 41)})
        ],
        holdout_failures=failures,
        holdout_chance=chance_to_confirm(auc, failures, failure_rate, likeness),
    )


@lru_cache(maxsize=32)
def _lesson(seed: int) -> dict[str, Any]:
    return lesson(seed)


@router.get("/lesson", dependencies=[Depends(computing)])
def fool_yourself(seed: Annotated[int, SEEDS] = 0) -> Lesson:
    """Classic mistakes on random numbers, and what each safeguard does about them."""
    found = _lesson(seed)
    *searching, later = found["searching"]
    return Lesson(
        seed=seed,
        searching=[Safeguard.model_validate(row) for row in searching],
        later=SecondLook.model_validate(later),
        chosen_outside=found["choosing"]["outside"],
        chosen_inside=found["choosing"]["inside"],
        peeked=found["peeking"]["scores"],
        first_look=found["peeking"]["first"],
    )


@router.get("/league")
def league(db: Db) -> League:
    """Which method finds planted changes, at the same false alarm rate."""
    return League.model_validate(document(db, "league"))


@router.get("/fault/{signal}", dependencies=[Depends(computing)])
def planted_fault(
    state: Shared,
    signal: SignalName,
    fault: Literal["step", "slope", "noise", "stuck"] = "step",
    size: Annotated[float, Query(ge=0, le=10)] = 1,
    at: Annotated[int, Query(ge=100, le=700)] = 400,
    seed: Annotated[int, SEEDS] = 0,
) -> PlantedFault:
    """Plant one change in a real signal, and see whether and where it is found."""
    values = state.parts[signal].to_numpy(dtype=float)
    present = values[~np.isnan(values)]
    if len(present) < 200 or present.min() == present.max():
        raise errors.problem(422, f"{signal} has too few readings, or never changes.")
    found = faults.try_fault(values, fault, size, at, 800, seed)
    return PlantedFault(signal=signal, **found)


@router.get("/whole-process")
def whole_process(db: Db) -> WholeProcess:
    """All families of signals watched at once, with limits checked on unseen parts."""
    return WholeProcess.model_validate(document(db, "multivariate"))


@router.get("/reproductions")
def reproductions(state: Shared) -> list[Reproduction]:
    """Published results that can be worked out again here, and how that went."""
    return [Reproduction.model_validate(row) for row in state.jobs.overview()]


@router.post("/reproductions/{name}", status_code=202, dependencies=[Depends(computing)])
def reproduce(state: Shared, name: str) -> Reproduction:
    """Work one published result out again. One at a time, and never the holdout."""
    if name not in jobs.JOBS:
        raise errors.problem(404, f"There is nothing to reproduce called {name!r}.")
    state.jobs.start(name)
    return next(r for r in reproductions(state) if r.name == name)
