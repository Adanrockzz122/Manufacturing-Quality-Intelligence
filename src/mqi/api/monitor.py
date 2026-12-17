"""Routes that work something out on request: charts, comparisons, alarm budgets, replays."""

from datetime import datetime, timedelta
from typing import Annotated, Any, Literal

import numpy as np
from fastapi import APIRouter, Depends, Path, Query
from pydantic import BaseModel, ConfigDict, Field

from mqi.analytics import spc
from mqi.analytics.alerts import RUN, Rule
from mqi.analytics.compare import MIN_PARTS, compare, expected_shifts
from mqi.analytics.monitoring import MATERIAL_SHIFT
from mqi.analytics.signals import wilson_interval
from mqi.api import errors
from mqi.api import models as m
from mqi.api.deps import Db, Shared, SignalName, State, computing, document
from mqi.data.columns import FAILED, PART_ID, SIGNALS, TESTED_AT

router = APIRouter(prefix="/api", tags=["monitoring"])
PartNumber = Annotated[int, Query(ge=1, le=2**31 - 1)]


class ChartPoint(m.Response):
    part_id: int
    tested_at: datetime
    value: float
    point: float = Field(description="What the chart draws: the value, its average or its sum")
    lower: float
    upper: float


class ChartAlarm(m.Response):
    part_id: int
    rule: str


class ControlChart(m.Response):
    signal: str
    kind: Literal["individuals", "ewma", "cusum"]
    limits: Literal["textbook", "resampled"]
    centre: float
    spread: float
    limit: float = Field(description="In spreads of what the chart draws")
    quiet: int = Field(description="Parts between false alarms that the limit aims for")
    reference_parts: int
    reference_from: int
    reference_to: int
    likeness: float = Field(description="How much each reference part resembles the one before")
    points: list[ChartPoint]
    alarms: list[ChartAlarm]
    rules: dict[str, str]


class Delay(m.Response):
    shift: float = Field(description="Size of the change, in spreads")
    parts: float = Field(description="Average parts until the alarm")


class BudgetChart(m.Response):
    kind: Literal["individuals", "ewma", "cusum"]
    limit: float
    delays: list[Delay]


class AlarmBudget(m.Response):
    per_day: float
    parts_per_day: float
    families: int
    quiet: float = Field(description="Parts between false alarms that each family is allowed")
    charts: list[BudgetChart] = Field(description="For independent readings with a bell shape")
    three_spreads: float = Field(description="Alarms for each part at the usual three spreads")
    budgeted: float = Field(description="Alarms for each part at this budget's limit")
    reference_parts: int


class Stretch(m.Response):
    first_part: int
    last_part: int
    start: datetime
    end: datetime
    parts: int
    failures: int
    rate: float
    low: float
    high: float


class ComparedSignal(m.SignalShift):
    pass


class Comparison(m.Response):
    """Exploratory: the user chose the stretches, so a striking result may be a chosen one."""

    reference: Stretch
    now: Stretch
    overlap: bool
    threshold: float
    shifted: int
    expected: m.Interval | None
    signals: list[ComparedSignal]


class SeenEvent(m.Response):
    part: int
    date: datetime
    families: int
    limit: int


class Checkpoint(m.Response):
    parts: int
    part: int
    date: datetime
    window: int
    window_start: int
    shifted: int
    expected: m.Interval | None
    changes: int
    events: list[SeenEvent]


class KnownRate(m.Response):
    parts: int
    failures: int
    rate: float
    low: float
    high: float


class Moment(Checkpoint):
    """What was known at one checkpoint, and nothing later."""

    delay: int = Field(description="Days from testing until a result is known. An assumption")
    results_until: datetime
    so_far: KnownRate | None
    recent: KnownRate | None = Field(description="Among the latest 196 parts with results")
    signals: list[m.SignalShift]


class RuleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    distance: float = Field(ge=0.5, le=10, description="Standard deviations of earlier runs")
    hold: int = Field(ge=1, le=10, description="Runs in a row")
    families: int = Field(ge=1, le=100)
    watch: Literal["readings", "measuring"] = "readings"


class RuleAlert(m.Response):
    part: int
    date: datetime
    signals: list[str] = Field(description="One signal for each family that moved")


class RuleReplay(m.Response):
    run: int = Field(description="Parts in one run")
    learning: int = Field(description="Parts before the rule can start")
    alerts: list[RuleAlert]
    by_chance: m.Interval = Field(
        description="Alerts when the same runs come in a random order, so that nothing lasts"
    )


def _rows(state: State, first: int, last: int) -> np.ndarray:
    number = state.parts[PART_ID].to_numpy()
    return np.flatnonzero((number >= first) & (number <= last))


@router.get("/control-chart/{signal}", dependencies=[Depends(computing)])
def control_chart(
    state: Shared,
    signal: SignalName,
    kind: Literal["individuals", "ewma", "cusum"] = "individuals",
    limits: Literal["textbook", "resampled"] = "resampled",
    first: PartNumber = 1,
    last: PartNumber = 392,
    quiet: Annotated[int, Query(ge=50, le=5000)] = 370,
) -> ControlChart:
    """One signal as a control chart, with limits learned from the parts `first` to `last`."""
    parts = state.parts
    values = parts[signal].to_numpy(dtype=float)
    rows = np.flatnonzero(~np.isnan(values))
    number = parts[PART_ID].to_numpy()[rows]
    reference = (number >= first) & (number <= last)
    try:
        chart = spc.control_chart(
            values[rows], reference, kind, quiet=quiet if limits == "resampled" else None
        )
    except ValueError as error:
        raise errors.problem(422, f"This chart cannot be made: {error}.") from error
    z = values[rows][reference] - values[rows][reference].mean()
    likeness = float((z[1:] * z[:-1]).sum() / (z**2).sum())
    times = parts[TESTED_AT].iloc[rows]
    return ControlChart(
        signal=signal,
        kind=kind,
        limits=limits,
        centre=chart.centre,
        spread=chart.spread,
        limit=chart.limit,
        quiet=quiet,
        reference_parts=int(reference.sum()),
        reference_from=int(number[reference][0]),
        reference_to=int(number[reference][-1]),
        likeness=likeness,
        points=[
            ChartPoint(part_id=n, tested_at=at, value=v, point=p, lower=low, upper=high)
            for n, at, v, p, low, high in zip(
                number.tolist(),
                times,
                values[rows].tolist(),
                chart.points.tolist(),
                chart.lower.tolist(),
                chart.upper.tolist(),
                strict=True,
            )
        ],
        alarms=[ChartAlarm(part_id=int(number[i]), rule=rule) for i, rule in chart.alarms],
        rules=spc.RULES,
    )


@router.get("/alarm-budget")
def alarm_budget(
    db: Db, state: Shared, per_day: Annotated[float, Query(ge=0.05, le=50)] = 1
) -> AlarmBudget:
    """How strict the limits must be for a number of false alarms a day, and what that costs."""
    families = document(db, "families")["families"]
    parts = state.parts
    stand_ins = [f["representative"] for f in families]
    days = parts[TESTED_AT].dt.date.nunique()
    parts_per_day = len(parts) / days
    quiet = max(10.0, parts_per_day * len(stand_ins) / per_day)
    charts = []
    for kind in ("individuals", "ewma", "cusum"):
        limit = spc.normal_limit(kind, quiet)
        delays = [
            Delay(shift=shift, parts=spc.run_length(kind, limit, shift)) for shift in (0.5, 1, 2, 3)
        ]
        charts.append(BudgetChart(kind=kind, limit=limit, delays=delays))
    # What the individuals chart really does, when it learns from the first quarter.
    reference = len(parts) // 4
    values = parts[stand_ins].to_numpy(dtype=float)
    learned = values[:reference]
    known = (~np.isnan(learned)).sum(axis=0) >= spc.MIN_REFERENCE
    learned, later = learned[:, known], values[reference:, known]
    spread = np.nanmean(np.abs(np.diff(learned, axis=0)), axis=0) / spc.D2
    usable = spread > 0
    z = np.abs(later[:, usable] - np.nanmean(learned, axis=0)[usable]) / spread[usable]
    return AlarmBudget(
        per_day=per_day,
        parts_per_day=parts_per_day,
        families=len(stand_ins),
        quiet=quiet,
        charts=charts,
        three_spreads=float((np.nan_to_num(z) > 3).sum(axis=1).mean()),
        budgeted=float((np.nan_to_num(z) > charts[0].limit).sum(axis=1).mean()),
        reference_parts=reference,
    )


@router.get("/compare", dependencies=[Depends(computing)])
def compare_stretches(
    state: Shared,
    first: PartNumber,
    last: PartNumber,
    reference: Literal["before", "previous", "window", "range"] = "before",
    window: Annotated[int, Query(ge=MIN_PARTS, le=5000)] = 392,
    reference_first: PartNumber = 1,
    reference_last: PartNumber = 1,
) -> Comparison:
    """Compare any stretch of parts with a reference: everything before it, as many parts just
    before it, a window of a chosen length just before it, or any other stretch."""
    now = _rows(state, first, last)
    everything = _rows(state, 1, first - 1) if first > 1 else np.array([], dtype=int)
    before = {
        "before": everything,
        "previous": everything[-len(now) :],
        "window": everything[-window:],
        "range": _rows(state, reference_first, reference_last),
    }[reference]
    for name, rows in (("stretch", now), ("reference", before)):
        if len(rows) < MIN_PARTS:
            raise errors.problem(
                422, f"The {name} holds {len(rows)} parts. At least {MIN_PARTS} are needed."
            )
    overlap = len(np.intersect1d(now, before)) > 0
    table = compare(state.readings, before, now)
    expected = None if overlap else expected_shifts(state.readings, before, now, seed=0)
    records = table.to_dict("records")
    return Comparison(
        reference=_stretch(state, before),
        now=_stretch(state, now),
        overlap=overlap,
        threshold=MATERIAL_SHIFT,
        shifted=int(table["shifted"].sum()),
        expected=None
        if expected is None
        else m.Interval(value=expected.value, low=expected.low, high=expected.high),
        signals=[
            ComparedSignal(
                signal=signal,
                missing=row["missing"],
                missing_before=row["missing_before"],
                shift_index=_number(row["index"]),
                shifted=bool(row["shifted"]),
                readings_index=_number(row["readings_index"]),
                readings_shifted=bool(row["readings_shifted"]),
                measuring_changed=bool(row["measuring_changed"]),
            )
            for signal, row in zip(SIGNALS, records, strict=True)
        ],
    )


def _number(value: Any) -> float | None:
    return None if value is None or np.isnan(value) else float(value)


def _stretch(state: State, rows: np.ndarray) -> Stretch:
    chosen = state.parts.iloc[rows]
    failures = int(chosen[FAILED].sum())
    low, high = wilson_interval(failures, len(rows))
    return Stretch(
        first_part=int(chosen[PART_ID].iloc[0]),
        last_part=int(chosen[PART_ID].iloc[-1]),
        start=chosen[TESTED_AT].iloc[0],
        end=chosen[TESTED_AT].iloc[-1],
        parts=len(rows),
        failures=failures,
        rate=failures / len(rows),
        low=low,
        high=high,
    )


@router.get("/replay")
def replay(db: Db) -> list[Checkpoint]:
    """The moments at which the record can be seen as it stood then."""
    rows = document(db, "replay")["checkpoints"]
    return [Checkpoint.model_validate(row) for row in rows]


@router.get("/replay/{parts}")
def replay_moment(
    db: Db,
    state: Shared,
    parts: Annotated[int, Path(ge=1, le=2**31 - 1)],
    delay: Annotated[int, Query(ge=0, le=60, description="Days until a result is known")] = 2,
) -> Moment:
    """What was known once this many parts had been measured. Nothing later is used."""
    row = next((c for c in document(db, "replay")["checkpoints"] if c["parts"] == parts), None)
    if row is None:
        raise errors.problem(404, f"There is no checkpoint at {parts} parts.")
    so_far = state.parts.iloc[:parts]
    until = datetime.fromisoformat(row["date"]) - timedelta(days=delay)
    known = so_far.loc[so_far[TESTED_AT] <= until, FAILED].to_numpy()
    signals = [
        m.SignalShift(
            signal=signal,
            missing=0,
            missing_before=None,
            shift_index=index,
            shifted=shifted,
            readings_index=None,
            readings_shifted=None,
            measuring_changed=None,
        )
        for signal, index, shifted in zip(SIGNALS, row["indices"], row["is_shifted"], strict=True)
    ]
    return Moment(
        **Checkpoint.model_validate(row).model_dump(),
        delay=delay,
        results_until=until,
        so_far=_known_rate(known),
        recent=_known_rate(known[-row["window"] :]),
        signals=signals,
    )


def _known_rate(failed: np.ndarray) -> KnownRate | None:
    if len(failed) == 0:
        return None
    failures = int(failed.sum())
    low, high = wilson_interval(failures, len(failed))
    return KnownRate(
        parts=len(failed), failures=failures, rate=failures / len(failed), low=low, high=high
    )


@router.post("/alerts", dependencies=[Depends(computing)])
def replay_rule(db: Db, state: Shared, request: RuleRequest) -> RuleReplay:
    """When a rule would have alerted, and how often it would have without any lasting change."""
    families = document(db, "families")["families"]
    stand_ins = [f["representative"] for f in families]
    try:
        timeline = state.timeline(tuple(stand_ins))
    except ValueError as error:
        raise errors.problem(422, f"The record is too short: {error}.") from error
    rule = Rule(request.distance, request.hold, request.families, request.watch)
    chance = np.array(timeline.by_chance(rule))
    parts = state.parts
    return RuleReplay(
        run=RUN,
        learning=timeline.learning,
        alerts=[
            RuleAlert(
                part=int(parts[PART_ID].iloc[alert["run"] * RUN]),
                date=parts[TESTED_AT].iloc[alert["run"] * RUN],
                signals=[stand_ins[i] for i in alert["families"]],
            )
            for alert in timeline.alerts(rule)
        ],
        by_chance=m.Interval(
            value=float(np.median(chance)),
            low=float(np.quantile(chance, 0.025)),
            high=float(np.quantile(chance, 0.975)),
        ),
    )
