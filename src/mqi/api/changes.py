"""Routes for dated changes: of signals, of measuring, of the failure rate, and together."""

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Path
from pydantic import Field

from mqi.api import errors
from mqi.api import models as m
from mqi.api.deps import Db, SignalName, document

router = APIRouter(prefix="/api", tags=["changes"])


class Onset(m.Response):
    """A dated change. The range is where the date would fall in resampled data, 95%."""

    part: int = Field(description="The first part after the change")
    part_low: int
    part_high: int
    date: datetime
    date_low: datetime
    date_high: datetime
    p: float
    gradual: bool = Field(description="A steady drift describes it better than a step")
    before: float
    after: float


class SignalOnsets(m.Response):
    signal: str
    changes: list[Onset]


class Plan(m.Response):
    signals: list[str]
    missing: float
    changes: list[Onset] = Field(description="Levels are shares of parts without a value")


class Onsets(m.Response):
    compared: int
    max_p: float
    signals: list[SignalOnsets]
    plans: list[Plan]


class Event(m.Response):
    event: int
    part: int
    part_first: int
    part_last: int
    date: datetime
    date_first: datetime
    date_last: datetime
    families: int = Field(description="Families of signals that changed around this date")
    limit: int = Field(description="Families needed to stand out from a random scatter")
    readings: list[str]
    measuring: list[str]


class DatedChange(m.Response):
    part: int
    kind: Literal["readings", "measuring"]
    signals: int


class Agreement(m.Response):
    states: int
    agreement: float = Field(description="1 if two halves of the signals give the same states")


class StateRun(m.Response):
    start_part: int
    end_part: int
    start: datetime
    end: datetime
    state: int


class States(m.Response):
    run: int
    states: int = Field(description="Zero if no grouping could be found again")
    agreement: list[Agreement]
    runs: list[StateRun]


class Events(m.Response):
    changes: int
    reach: int
    events: list[Event]
    dates: list[DatedChange]
    states: States


class RollingRate(m.Response):
    part: int
    date: datetime
    rate: float
    low: float
    high: float


class RateChange(Onset):
    before_interval: tuple[float, float]
    after_interval: tuple[float, float]


class Alarm(m.Response):
    direction: Literal["up", "down"]
    part: int
    date: datetime
    usual: float = Field(description="The rate it had learned as usual")


class FailureMonitor(m.Response):
    window: int
    rates: list[RollingRate]
    changes: list[RateChange] = Field(description="Found with hindsight")
    reference_parts: int
    reference_rate: float
    quiet: int = Field(description="Parts between false alarms, if the rate never changes")
    ratio: float
    alarms: list[Alarm] = Field(description="As they would have rung, looking only backwards")


@router.get("/events")
def events(db: Db) -> Events:
    """Dates around which more signals changed than chance would gather."""
    return Events.model_validate(document(db, "events") | {"states": document(db, "states")})


@router.get("/events/{event}")
def one_event(db: Db, event: Annotated[int, Path(ge=1, le=1000)]) -> Event:
    """One event, with the signals that changed around it."""
    found = next((e for e in document(db, "events")["events"] if e["event"] == event), None)
    if found is None:
        raise errors.problem(404, f"There is no event {event}.")
    return Event.model_validate(found)


@router.get("/onsets")
def onsets(db: Db) -> Onsets:
    """When each signal changed, in its readings and in how often it was measured."""
    content = document(db, "onsets")
    rows = [{"signal": s, "changes": c} for s, c in sorted(content["signals"].items())]
    return Onsets.model_validate(content | {"signals": rows})


@router.get("/onsets/{signal}")
def signal_onsets(db: Db, signal: SignalName) -> SignalOnsets:
    """When one signal changed. Empty if nothing stood out."""
    found = document(db, "onsets")["signals"].get(signal, [])
    return SignalOnsets.model_validate({"signal": signal, "changes": found})


@router.get("/failure-monitor")
def failure_monitor(db: Db) -> FailureMonitor:
    """The failure rate part by part, when it changed, and when an alarm would have rung."""
    return FailureMonitor.model_validate(document(db, "failure_monitor"))
