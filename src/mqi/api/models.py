"""The shape of every request and response. The interface's types are generated from these."""

from datetime import datetime
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field


class Response(BaseModel):
    model_config = ConfigDict(from_attributes=True, protected_namespaces=())


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: list[str] = []


class ErrorResponse(BaseModel):
    """Every failed request has this shape."""

    error: ErrorDetail


class Interval(Response):
    value: float
    low: float
    high: float


class Rate(Response):
    parts: int
    failures: int
    rate: float
    low: float
    high: float


class Week(Rate):
    week: datetime


class PeriodRate(Rate):
    period: int
    start: datetime
    end: datetime


class Shift(Response):
    period: int
    parts: int
    shifted: int
    compared: int
    worst: list[str]


class Signal(Response):
    signal: str
    missing: float = Field(description="Share of parts without a value")
    distinct: int
    effect: float | None = Field(
        description="AUC of the signal alone, comparing parts only within time periods"
    )
    effect_q: float | None = Field(description="Adjusted for testing hundreds of signals")
    time_correlation: float | None
    time_q: float | None


class Caution(Response):
    """What the final holdout showed. Sent with every risk, so it cannot be overlooked."""

    message: str
    holdout_roc_auc: Interval


class Overview(Response):
    credit: str
    parts: int
    failures: int
    signals: int
    weeks: list[Week]
    periods: list[PeriodRate]
    shifts: list[Shift]
    linked_signals: list[Signal] = Field(
        description="Signals linked to failure within time periods, strongest evidence first"
    )


class SignalPage(Response):
    total: int
    items: list[Signal]


class SignalPeriod(Response):
    period: int
    low: float | None
    median: float | None
    high: float | None
    missing: float


class Measurement(Response):
    part_id: int
    tested_at: datetime
    failed: bool
    value: float


class SignalDetail(Signal):
    passed_median: float | None
    passed_spread: float | None
    periods: list[SignalPeriod]
    measurements: list[Measurement]


class ScoredPart(Response):
    part_id: int
    tested_at: datetime
    scored_by: str
    risk: float
    risk_rank: int
    failed: bool | None = Field(description="Hidden unless results are asked for")


class PartPage(Response):
    caution: Caution
    total: int
    items: list[ScoredPart]


class Reason(Response):
    position: int
    signal: str
    contribution: float


class Deviation(Response):
    signal: str
    value: float | None
    deviation: float | None = Field(
        description="Distance from the usual level of passed parts, in standard deviations"
    )


class PartDetail(Response):
    caution: Caution
    part_id: int
    tested_at: datetime
    failed: bool
    period: int
    score: ScoredPart | None = Field(description="Empty for the parts the first model learned from")
    reasons: list[Reason]
    reasons_scale: str
    fingerprint: list[Deviation]


class Health(Response):
    scored_by: str
    parts: int
    failures: int
    predicted_rate: float
    actual_rate: float
    roc_auc: float
    roc_auc_low: float
    roc_auc_high: float


class CapacityPoint(Response):
    inspected: int
    expected_found: float
    found_at_random: float
    actually_found: int


class ModelDetail(Response):
    caution: Caution
    model: str
    calibrated: bool
    commit: str
    loaded_at: datetime
    record: dict[str, Any]
    health: list[Health]
    capacity: list[CapacityPoint] = Field(description="For the holdout")


class Drift(Response):
    periods: list[PeriodRate]
    shifts: list[Shift]


class ScoreRequest(BaseModel):
    """Measurements by signal name. Anything left out or null counts as missing."""

    model_config = ConfigDict(
        extra="forbid", json_schema_extra={"example": {"signals": {"S060": 12.5, "S001": None}}}
    )

    signals: dict[str, Annotated[float, Field(allow_inf_nan=False)] | None] = Field(min_length=1)


class ScoreResponse(Response):
    caution: Caution
    risk: float
    raw_score: float
    base_value: float
    reasons: list[Reason]
    reasons_scale: str
    missing_signals: int


Cost = Annotated[float, Field(ge=0, le=1e12, allow_inf_nan=False)]
Share = Annotated[float, Field(ge=0, le=1)]


class SimulationRequest(BaseModel):
    """All amounts are the user's own assumptions. There are no defaults."""

    model_config = ConfigDict(extra="forbid")

    parts: int = Field(ge=1, le=1_000_000_000)
    failure_rate: Share
    inspected_share: Annotated[float, Field(gt=0, le=1)]
    inspection_cost: Cost
    found_failure_cost: Cost
    escaped_failure_cost: Cost


class SimulationResponse(Response):
    caution: Caution
    simulated: bool
    assumptions: SimulationRequest
    recall: Interval
    saving: Interval
    saving_with_random_inspection: float
    break_even_recall: float | None


class ScenarioRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=80)
    assumptions: SimulationRequest


class ScenarioResponse(Response):
    id: int
    name: str
    assumptions: SimulationRequest
    created_at: datetime


class Status(Response):
    status: str
