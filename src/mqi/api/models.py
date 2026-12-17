"""The shape of every request and response. The interface's types are generated from these."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field

# A signal counts as linked to failure below this adjusted probability.
LINKED_Q = 0.05
# No control characters. The database refuses one of them, and none belongs in a name.
PLAIN_TEXT = r"^[^\x00-\x1f]*$"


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

    @computed_field(
        description="Differs between passed and failed parts beyond chance, over the whole data. "
        "See links_check for whether such differences lasted"
    )
    def linked(self) -> bool:
        return self.effect_q is not None and self.effect_q < LINKED_Q


class SignalShift(Response):
    signal: str
    missing: float = Field(description="Share of this period's parts without a value")
    missing_before: float | None = Field(
        description="The same share over all earlier parts. A change in it counts as a shift too"
    )
    shift_index: float | None = Field(
        description="Population stability index against all earlier periods. "
        "Empty in the first period, and for signals never measured before"
    )
    shifted: bool | None
    readings_index: float | None = Field(description="The same index, on readings alone")
    readings_shifted: bool | None
    measuring_changed: bool | None = Field(
        description="Measured on a share of parts that differs by more than 10 points"
    )


class LinksCheck(Response):
    """Whether signals linked to failure in earlier parts still were in later ones."""

    signals: int
    parts: int
    failures: int
    effect: Interval = Field(
        description="Average AUC in the later parts, within periods. 0.5 means no difference"
    )
    p: float
    held: bool = Field(description="By the reading fixed beforehand: p below 0.05")


class PeriodShifts(Response):
    period: int
    expected: Interval | None = Field(
        description="Shifted signals to expect if this period were scattered stretches of the "
        "timeline so far. Empty in the first period"
    )
    threshold: float = Field(description="The index above which a shift counts as material")
    signals: list[SignalShift]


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
        description="Signals that differed in failed parts from the same period, strongest "
        "evidence first. See links_check for whether that lasted"
    )
    links_check: LinksCheck


class SignalPage(Response):
    links_check: LinksCheck
    total: int
    items: list[Signal]


class SignalPeriod(Response):
    period: int
    low: float | None
    median: float | None
    high: float | None
    missing: float
    shift_index: float | None
    shifted: bool | None
    readings_shifted: bool | None
    measuring_changed: bool | None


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
    usual: Literal["before", "whole"] = Field(
        description="Whether the fingerprint compares with earlier periods only, or with the "
        "whole record, which includes parts made later"
    )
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


class Evidence(Response):
    """The chosen model on one set of parts, always compared only within time periods."""

    source: Literal["validation", "later_windows", "holdout"]
    parts: int
    failures: int
    roc_auc: Interval


class ModelResult(Response):
    """One model on the holdout."""

    model: str
    chosen: bool
    roc_auc: Interval
    pr_auc: Interval
    found_at_20_percent: Interval


class CalibrationGroup(Response):
    parts: int
    failures: int
    predicted: float
    rate: float
    low: float
    high: float


class Driver(Response):
    signal: str
    median_rank: float
    folds_in_top_10: int


class ModelDetail(Response):
    caution: Caution
    model: str
    calibrated: bool
    commit: str
    data_sha256: str
    loaded_at: datetime
    evidence: list[Evidence]
    shuffle_p: float = Field(
        description="Chance of the validation result if signals said nothing about failure. "
        "Tested before calibration only"
    )
    holdout_results: list[ModelResult]
    calibration: list[CalibrationGroup] = Field(description="On the holdout, lowest risk first")
    drivers: list[Driver] = Field(description="Signals that mattered, most important first")
    driver_folds: int
    drivers_ever: int = Field(description="Signals among the ten most important in any fold")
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
    caught_share: Share = Field(default=1, description="Of the failures inspected")
    false_alarm_share: Share = Field(default=0, description="Of the good parts inspected")
    false_alarm_cost: Cost = 0


class SimulationResponse(Response):
    caution: Caution
    simulated: bool
    assumptions: SimulationRequest
    recall: Interval
    saving: Interval
    saving_with_random_inspection: float
    break_even_recall: float | None


class Swing(Response):
    assumption: str = Field(description="A field of the request, or recall for the model's")
    low: float = Field(description="Simulated saving at one end")
    high: float
    changes_sign: bool = Field(description="Whether the policy goes from paying to costing")


class PolicyCell(Response):
    x: int = Field(description="Step of the inspection cost")
    y: int = Field(description="Step of the cost of an escaped failure")
    winner: Literal["model", "random", "none", "unclear"]
    saving: float


class PolicyExploration(Response):
    caution: Caution
    simulated: bool
    saving: float
    factor: float = Field(
        description="Each assumption is moved to this many times, and this fraction of, its value"
    )
    swings: list[Swing]
    steps: list[float] = Field(description="Multiples of the given costs along both axes")
    cells: list[PolicyCell]


class ScenarioRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=80, pattern=PLAIN_TEXT)
    assumptions: SimulationRequest


class ScenarioResponse(Response):
    id: int
    name: str
    assumptions: SimulationRequest
    created_at: datetime


class Status(Response):
    status: str
