"""The application and its routes."""

import csv
import io
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from importlib.metadata import version
from typing import Annotated, Any, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, Depends, FastAPI, Path, Query, Response
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from mqi.analytics.health import calibration_groups, recall_for_share
from mqi.analytics.monitoring import MATERIAL_SHIFT
from mqi.analytics.queue import capacity_curve
from mqi.analytics.simulate import Assumptions, simulate
from mqi.analytics.simulate import explore as explore_assumptions
from mqi.api import (
    assistant,
    changes,
    dossier,
    errors,
    evidence,
    explore,
    factory,
    guard,
    monitor,
    people,
    plant,
    progress,
    records,
    similar,
    web,
)
from mqi.api import models as m
from mqi.api.deps import Db, Shared, SignalName, State, active_run, computing
from mqi.config import Settings
from mqi.data.columns import SIGNALS
from mqi.db import tables as t
from mqi.explain.contributions import explain
from mqi.explain.scoring import TOP
from mqi.models.registry import RegistryError

CREDIT = (
    "McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. "
    "https://doi.org/10.24432/C54305. Licensed under CC BY 4.0. "
    "Semiconductor production data, with columns renamed and times parsed."
)
HOLDOUT = "holdout"
# Far more than typing into the simulator needs, and little enough to keep the computer usable.
COMPUTED_PER_MINUTE = 240
KNOWN_SIGNALS = frozenset(SIGNALS)

Scorer = Annotated[str, Query(max_length=20, pattern=m.PLAIN_TEXT)]
Limit = Annotated[int, Query(ge=1, le=200)]
Offset = Annotated[int, Query(ge=0, le=1_000_000)]


router = APIRouter(prefix="/api")


@router.get("/health", tags=["status"])
def health() -> m.Status:
    """The service is running."""
    return m.Status(status="ok")


@router.get("/ready", tags=["status"])
def ready(state: Shared, db: Db) -> m.Status:
    """The service can reach a database that holds results."""
    if not progress.read(state.settings.artifacts_dir)["done"]:
        raise errors.problem(503, "The results are still being prepared.")
    db.execute(text("SELECT 1"))
    active_run(db)
    return m.Status(status="ready")


@router.get("/overview", tags=["results"])
def overview(db: Db) -> m.Overview:
    """Failure rates and shifts through time, and the signals that differed in failed parts."""
    linked = db.scalars(
        select(t.SignalStat)
        .where(t.SignalStat.effect_q < m.LINKED_Q)
        .order_by(t.SignalStat.effect_q, t.SignalStat.signal)
    ).all()
    drift_result = drift(db)
    return m.Overview(
        credit=CREDIT,
        parts=sum(p.parts for p in drift_result.periods),
        failures=sum(p.failures for p in drift_result.periods),
        signals=db.scalar(select(func.count()).select_from(t.SignalStat)) or 0,
        weeks=[
            m.Week.model_validate(w)
            for w in db.scalars(select(t.WeeklyFailure).order_by(t.WeeklyFailure.week))
        ],
        periods=drift_result.periods,
        shifts=drift_result.shifts,
        linked_signals=[m.Signal.model_validate(s) for s in linked],
        links_check=_links_check(db),
    )


@router.get("/drift", tags=["results"])
def drift(db: Db) -> m.Drift:
    """How many signals moved away from everything before, period by period."""
    return m.Drift(
        periods=[
            m.PeriodRate.model_validate(p)
            for p in db.scalars(select(t.Period).order_by(t.Period.period))
        ],
        shifts=[
            m.Shift.model_validate(s)
            for s in db.scalars(select(t.DriftStat).order_by(t.DriftStat.period))
        ],
    )


@router.get("/periods/{period}/shifts", tags=["results"])
def period_shifts(db: Db, period: Annotated[int, Path(ge=0, le=1000)]) -> m.PeriodShifts:
    """How far every signal moved in one period, in file order."""
    rows = db.scalars(
        select(t.SignalPeriod)
        .where(t.SignalPeriod.period == period)
        .order_by(t.SignalPeriod.signal)
    ).all()
    if not rows:
        raise errors.problem(404, f"There is no period {period}.")
    missing = func.sum(t.SignalPeriod.missing * t.Period.parts) / func.sum(t.Period.parts)
    earlier = db.execute(
        select(t.SignalPeriod.signal, missing)
        .join(t.Period, t.Period.period == t.SignalPeriod.period)
        .where(t.SignalPeriod.period < period)
        .group_by(t.SignalPeriod.signal)
    )
    before = {row[0]: row[1] for row in earlier}
    expected = next(
        (row for row in active_run(db).record["shifts_expected"] if row["period"] == period), None
    )
    return m.PeriodShifts(
        period=period,
        expected=expected
        and m.Interval(
            value=expected["expected"], low=expected["expected_low"], high=expected["expected_high"]
        ),
        threshold=MATERIAL_SHIFT,
        signals=[
            m.SignalShift(
                signal=row.signal,
                missing=row.missing,
                missing_before=before.get(row.signal),
                shift_index=row.shift_index,
                shifted=row.shifted,
                readings_index=row.readings_index,
                readings_shifted=row.readings_shifted,
                measuring_changed=row.measuring_changed,
            )
            for row in rows
        ],
    )


@router.get("/signals", tags=["signals"])
def signals(
    db: Db,
    search: Annotated[
        str, Query(max_length=10, pattern=m.PLAIN_TEXT, description="Part of a signal's name")
    ] = "",
    sort: Literal["signal", "effect", "time_correlation", "missing"] = "signal",
    linked_only: bool = False,
    limit: Annotated[int, Query(ge=1, le=len(SIGNALS), description="All of them fit")] = 50,
    offset: Offset = 0,
) -> m.SignalPage:
    """Signals, sorted by name or by strength. Those without a value for the sort come last."""
    query = select(t.SignalStat)
    if search:
        query = query.where(t.SignalStat.signal.icontains(search, autoescape=True))
    if linked_only:
        query = query.where(t.SignalStat.effect_q < m.LINKED_Q)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    order = {
        "signal": t.SignalStat.signal.asc(),
        "effect": func.abs(t.SignalStat.effect - 0.5).desc().nulls_last(),
        "time_correlation": func.abs(t.SignalStat.time_correlation).desc().nulls_last(),
        "missing": t.SignalStat.missing.desc(),
    }[sort]
    rows = db.scalars(query.order_by(order, t.SignalStat.signal).limit(limit).offset(offset))
    return m.SignalPage(
        links_check=_links_check(db),
        total=total,
        items=[m.Signal.model_validate(row) for row in rows],
    )


@router.get("/signals/{signal}", tags=["signals"])
def signal_detail(db: Db, signal: SignalName) -> m.SignalDetail:
    """One signal through time, with every measurement."""
    stat = db.get(t.SignalStat, signal)
    if stat is None:
        raise errors.problem(404, f"There is no signal {signal}.")
    periods = db.scalars(
        select(t.SignalPeriod)
        .where(t.SignalPeriod.signal == signal)
        .order_by(t.SignalPeriod.period)
    )
    measurements = db.execute(
        select(t.Part.part_id, t.Part.tested_at, t.Part.failed, t.PartSignal.value)
        .join(t.PartSignal, t.PartSignal.part_id == t.Part.part_id)
        .where(t.PartSignal.signal == signal)
        .order_by(t.Part.part_id)
    )
    return m.SignalDetail(
        **m.Signal.model_validate(stat).model_dump(),
        passed_median=stat.passed_median,
        passed_spread=stat.passed_spread,
        periods=[m.SignalPeriod.model_validate(p) for p in periods],
        measurements=[m.Measurement.model_validate(row) for row in measurements],
    )


@router.get("/parts", tags=["parts"])
def parts(
    db: Db,
    scored_by: Scorer = HOLDOUT,
    min_risk: Annotated[float, Query(ge=0, le=1)] = 0,
    show_results: Annotated[bool, Query(description="Include what testing found")] = False,
    limit: Limit = 50,
    offset: Offset = 0,
) -> m.PartPage:
    """The inspection queue, riskiest first, for the parts scored by one model."""
    query = (
        select(t.PartScore, t.Part.tested_at, t.Part.failed)
        .join(t.Part, t.Part.part_id == t.PartScore.part_id)
        .where(t.PartScore.scored_by == scored_by, t.PartScore.risk >= min_risk)
    )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    if total == 0:
        _known_scorer(db, scored_by)
    rows = db.execute(query.order_by(t.PartScore.risk_rank).limit(limit).offset(offset))
    return m.PartPage(
        caution=_caution(db),
        total=total,
        items=[
            _scored(s, tested_at, failed if show_results else None) for s, tested_at, failed in rows
        ],
    )


@router.get("/parts/export", tags=["parts"], response_class=Response)
def export_parts(
    db: Db,
    inspected: Annotated[int, Query(ge=1, le=10_000, description="How many, riskiest first")],
    scored_by: Scorer = HOLDOUT,
    show_results: Annotated[bool, Query(description="Include what testing found")] = False,
) -> Response:
    """The parts an inspection policy would pick, as CSV with the credit and the caution."""
    _known_scorer(db, scored_by)
    rows = db.execute(
        select(t.PartScore, t.Part.tested_at, t.Part.failed)
        .join(t.Part, t.Part.part_id == t.PartScore.part_id)
        .where(t.PartScore.scored_by == scored_by)
        .order_by(t.PartScore.risk_rank)
        .limit(inspected)
    )
    caution = _caution(db)
    auc = caution.holdout_roc_auc
    text_file = io.StringIO()
    # Comments come first, so that the file cannot be passed on without them.
    text_file.write(f"# {CREDIT}\n")
    text_file.write(
        f"# {caution.message} Holdout ROC-AUC {auc.value:.3f} ({auc.low:.3f} to {auc.high:.3f}); "
        "0.5 is chance.\n"
    )
    writer = csv.writer(text_file, lineterminator="\n")
    writer.writerow(["rank", "part_id", "tested_at", "risk"] + ["failed"] * show_results)
    for score, tested_at, failed in rows:
        line = [score.risk_rank, score.part_id, tested_at.isoformat(), f"{score.risk:.4f}"]
        writer.writerow(line + [str(failed).lower()] * show_results)
    return Response(
        text_file.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="inspection-queue.csv"'},
    )


@router.get("/parts/{part_id}", tags=["parts"])
def part_detail(
    db: Db,
    part_id: Annotated[int, Path(ge=1, le=2**31 - 1)],
    usual: Annotated[
        Literal["before", "whole"],
        Query(description="Compare with earlier periods only, or with the whole record"),
    ] = "before",
) -> m.PartDetail:
    """One part: its score, the reasons for it, and how far each signal is from usual."""
    part = db.get(t.Part, part_id)
    if part is None:
        raise errors.problem(404, f"There is no part {part_id}.")
    score = db.get(t.PartScore, part_id)
    reasons = db.scalars(
        select(t.PartExplanation)
        .where(t.PartExplanation.part_id == part_id)
        .order_by(t.PartExplanation.position)
    )
    values = db.execute(
        select(
            t.SignalStat.signal,
            t.PartSignal.value,
            *(
                (t.SignalPeriod.usual_level, t.SignalPeriod.usual_spread)
                if usual == "before"
                else (t.SignalStat.passed_median, t.SignalStat.passed_spread)
            ),
        )
        .join(
            t.SignalPeriod,
            (t.SignalPeriod.signal == t.SignalStat.signal) & (t.SignalPeriod.period == part.period),
        )
        .outerjoin(
            t.PartSignal,
            (t.PartSignal.signal == t.SignalStat.signal) & (t.PartSignal.part_id == part_id),
        )
        .order_by(t.SignalStat.signal)
    )
    return m.PartDetail(
        caution=_caution(db),
        usual=usual,
        part_id=part.part_id,
        tested_at=part.tested_at,
        failed=part.failed,
        period=part.period,
        score=_scored(score, part.tested_at, part.failed) if score else None,
        reasons=[m.Reason.model_validate(r) for r in reasons],
        reasons_scale=active_run(db).record["explanation_scale"],
        fingerprint=[
            m.Deviation(signal=signal, value=value, deviation=_deviation(value, level, spread))
            for signal, value, level, spread in values
        ],
    )


@router.get("/model", tags=["model"])
def model(db: Db) -> m.ModelDetail:
    """The chosen model, its published results, and how its scores held up."""
    run = active_run(db)
    scored = _scored_frame(db)
    curve = capacity_curve(scored["risk"].to_numpy(), scored["failed"].to_numpy())
    health = [
        m.Health.model_validate(h)
        for h in db.scalars(select(t.ModelHealth).order_by(t.ModelHealth.position))
    ]
    record = run.record
    return m.ModelDetail(
        caution=_caution(db),
        model=run.model,
        calibrated=run.calibrated,
        commit=run.commit,
        data_sha256=run.data_sha256,
        loaded_at=run.loaded_at,
        evidence=_evidence(record, health),
        shuffle_p=record["development"]["permutation_p"],
        holdout_results=[
            m.ModelResult(
                model=run.model if name == "chosen" else name.removeprefix("baseline_"),
                chosen=name == "chosen",
                roc_auc=m.Interval(**result["roc_auc"]),
                pr_auc=m.Interval(**result["pr_auc"]),
                found_at_20_percent=m.Interval(**result["recall_at_20%"]),
            )
            for name, result in record["holdout"].items()
        ],
        calibration=[
            m.CalibrationGroup.model_validate(row)
            for row in calibration_groups(scored).to_dict("records")
        ],
        drivers=[m.Driver.model_validate(row) for row in record["stable_signals"]],
        driver_folds=record["explanation_folds"],
        drivers_ever=record["signals_ever_in_top_10"],
        health=health,
        capacity=[m.CapacityPoint.model_validate(row) for row in curve.to_dict("records")],
    )


@router.post("/score", tags=["model"], dependencies=[Depends(computing)])
def score(db: Db, state: Shared, request: m.ScoreRequest) -> m.ScoreResponse:
    """Score one part from its measurements, with the same steps used in training."""
    unknown = sorted(set(request.signals) - KNOWN_SIGNALS)
    if unknown:
        raise errors.problem(422, f"Unknown signals: {', '.join(unknown[:5])}")
    try:
        fitted, _record = state.model
        background = state.background
    except (RegistryError, FileNotFoundError) as error:
        raise errors.problem(503, "The model is not available here.") from error
    given = [request.signals.get(signal) for signal in SIGNALS]
    row = np.array([[np.nan if value is None else value for value in given]], dtype=float)
    explanation = explain(fitted, background, row)
    contributions = explanation.contributions.iloc[0]
    largest = contributions.abs().sort_values(ascending=False, kind="stable").index[:TOP]
    return m.ScoreResponse(
        caution=_caution(db),
        risk=float(fitted.predict_proba(row)[0, 1]),
        raw_score=float(contributions.sum() + explanation.base_value),
        base_value=explanation.base_value,
        reasons=[
            m.Reason(position=i, signal=name, contribution=float(contributions[name]))
            for i, name in enumerate(largest, start=1)
        ],
        reasons_scale=explanation.scale,
        missing_signals=sum(value is None for value in given),
    )


@router.post("/simulate", tags=["policy"], dependencies=[Depends(computing)])
def simulate_policy(db: Db, state: Shared, request: m.SimulationRequest) -> m.SimulationResponse:
    """Simulate an inspection policy, using what the model really found on the holdout."""
    recall = recall_for_share(
        _scored_frame(db), request.inspected_share, state.settings.random_seed
    )
    result = simulate(Assumptions(**request.model_dump()), recall.value, recall.low, recall.high)
    return m.SimulationResponse(caution=_caution(db), **result)


@router.post("/simulate/explore", tags=["policy"], dependencies=[Depends(computing)])
def explore_policy(db: Db, state: Shared, request: m.SimulationRequest) -> m.PolicyExploration:
    """Which assumption decides whether the policy pays, and where each policy wins."""
    recall = recall_for_share(
        _scored_frame(db), request.inspected_share, state.settings.random_seed
    )
    result = explore_assumptions(
        Assumptions(**request.model_dump()), recall.value, recall.low, recall.high
    )
    return m.PolicyExploration(caution=_caution(db), **result)


@router.get("/scenarios", tags=["policy"])
def scenarios(db: Db) -> list[m.ScenarioResponse]:
    """Saved assumptions, newest first."""
    rows = db.scalars(select(t.Scenario).order_by(t.Scenario.id.desc()).limit(200))
    return [m.ScenarioResponse.model_validate(row) for row in rows]


@router.post("/scenarios", status_code=201, tags=["policy"])
def save_scenario(db: Db, request: m.ScenarioRequest) -> m.ScenarioResponse:
    """Save a set of assumptions under a name that is not taken."""
    row = t.Scenario(name=request.name, assumptions=request.assumptions.model_dump())
    db.add(row)
    try:
        db.commit()
    except IntegrityError as error:
        raise errors.problem(409, f"A scenario named {request.name!r} already exists.") from error
    return m.ScenarioResponse.model_validate(row)


@router.delete("/scenarios/{scenario_id}", status_code=204, tags=["policy"])
def delete_scenario(db: Db, scenario_id: Annotated[int, Path(ge=1, le=2**31 - 1)]) -> None:
    """Remove a saved scenario."""
    row = db.get(t.Scenario, scenario_id)
    if row is None:
        raise errors.problem(404, f"There is no scenario {scenario_id}.")
    db.delete(row)
    db.commit()


def _links_check(db: Session) -> m.LinksCheck:
    found = active_run(db).record["links_check"]
    return m.LinksCheck(
        signals=found["signals"],
        parts=found["parts"],
        failures=found["failures"],
        effect=m.Interval(
            value=found["average_effect"],
            low=found["average_effect_low"],
            high=found["average_effect_high"],
        ),
        p=found["p"],
        held=found["p"] < m.LINKED_Q,
    )


def _caution(db: Session) -> m.Caution:
    auc = m.Interval(**active_run(db).record["holdout"]["chosen"]["roc_auc"])
    if auc.low > 0.5:
        message = "On parts it had never seen, the model did better than chance."
    else:
        message = (
            "Experimental. On parts it had never seen, the model was not shown to do better "
            "than chance."
        )
    return m.Caution(message=message, holdout_roc_auc=auc)


def _scored(score: t.PartScore, tested_at: Any, failed: bool | None) -> m.ScoredPart:
    return m.ScoredPart(
        part_id=score.part_id,
        tested_at=tested_at,
        scored_by=score.scored_by,
        risk=score.risk,
        risk_rank=score.risk_rank,
        failed=failed,
    )


def _evidence(record: dict[str, Any], health: list[m.Health]) -> list[m.Evidence]:
    """One measure across development and later production, so that they can be compared."""
    earlier = [h for h in health if h.scored_by != HOLDOUT]
    final = [h for h in health if h.scored_by == HOLDOUT]
    data, development = record["data"], record["development"]

    def auc(results: dict[str, Any]) -> m.Interval:
        return m.Interval(**results["roc_auc_within_periods"])

    return [
        m.Evidence(
            source="validation",
            parts=data["development_parts"],
            failures=data["development_failures"],
            roc_auc=auc(development["stratified"]),
        ),
        m.Evidence(
            source="later_windows",
            parts=sum(h.parts for h in earlier),
            failures=sum(h.failures for h in earlier),
            roc_auc=auc(development["later_production"]),
        ),
        m.Evidence(
            source="holdout",
            parts=sum(h.parts for h in final),
            failures=sum(h.failures for h in final),
            roc_auc=auc(record["holdout"]["chosen"]),
        ),
    ]


def _known_scorer(db: Session, scored_by: str) -> None:
    if db.get(t.ModelHealth, scored_by) is None:
        raise errors.problem(404, f"No parts were scored by {scored_by!r}.")


def _deviation(value: float | None, level: float | None, spread: float | None) -> float | None:
    if value is None or level is None or spread is None:
        return None
    if spread == 0:
        # Most passed parts read the same, so any other value has no scale to be measured on.
        return 0.0 if value == level else None
    return (value - level) / spread


def _scored_frame(db: Session) -> pd.DataFrame:
    rows = db.execute(
        select(t.PartScore.risk, t.Part.failed)
        .join(t.Part, t.Part.part_id == t.PartScore.part_id)
        .where(t.PartScore.scored_by == HOLDOUT)
        .order_by(t.PartScore.part_id)
    ).all()
    return pd.DataFrame(rows, columns=["risk", "failed"])


def create_app(settings: Settings | None = None) -> FastAPI:
    chosen = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.shared = State(chosen)
        yield
        app.state.shared.jobs.close()
        app.state.shared.engine.dispose()

    app = FastAPI(
        title="Manufacturing Quality Intelligence",
        version=version("mqi"),
        description=f"Quality analytics on SECOM. Risk scores are experimental.\n\n{CREDIT}",
        lifespan=lifespan,
        # The usual page loads its viewer from a public address. The interface has its own.
        docs_url=None,
        redoc_url=None,
        openapi_url="/api/openapi.json",
        # Short operation names, because the generated client uses them as function names.
        generate_unique_id_function=lambda route: route.name,
        responses={
            429: {"model": m.ErrorResponse, "description": "Too many requests"},
            422: {"model": m.ErrorResponse, "description": "The request is not valid"},
            503: {"model": m.ErrorResponse, "description": "Results are not available"},
        },
    )
    for part in (people, records, similar, plant, factory, assistant, dossier):
        app.include_router(part.router, dependencies=[Depends(people.admitted)])
    app.include_router(router, dependencies=[Depends(people.admitted)])
    for part in (explore, changes, monitor, evidence):
        app.include_router(part.router, dependencies=[Depends(people.admitted)])
    app.dependency_overrides[computing] = guard.RateLimit(COMPUTED_PER_MINUTE)
    errors.install(app)
    guard.install(app)
    if chosen.web_dir is not None:
        web.install(app, chosen.web_dir)
    return app
