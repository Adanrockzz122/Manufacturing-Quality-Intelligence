"""The database schema. Migrations in migrations/ must match it."""

from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    LargeBinary,
    MetaData,
    SmallInteger,
    String,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    # Named constraints can be changed by later migrations.
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(table_name)s_%(column_0_N_name)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "pk": "pk_%(table_name)s",
        }
    )


class Period(Base):
    __tablename__ = "period"

    period: Mapped[int] = mapped_column(SmallInteger, primary_key=True, autoincrement=False)
    # Source times have no time zone, so none is implied here.
    start: Mapped[datetime] = mapped_column(DateTime(timezone=False))
    end: Mapped[datetime] = mapped_column(DateTime(timezone=False))
    parts: Mapped[int]
    failures: Mapped[int]
    rate: Mapped[float]
    low: Mapped[float]
    high: Mapped[float]


class WeeklyFailure(Base):
    __tablename__ = "weekly_failure"

    week: Mapped[datetime] = mapped_column(DateTime(timezone=False), primary_key=True)
    parts: Mapped[int]
    failures: Mapped[int]
    rate: Mapped[float]
    low: Mapped[float]
    high: Mapped[float]


class Part(Base):
    __tablename__ = "part"

    part_id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    tested_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), index=True)
    failed: Mapped[bool]
    period: Mapped[int] = mapped_column(ForeignKey("period.period"))
    measured: Mapped[int]
    # Signals more than three spreads from what was usual before its period. Empty in the first.
    far_signals: Mapped[int | None]


class PartSignal(Base):
    """One measurement. Missing values have no row."""

    __tablename__ = "part_signal"
    __table_args__ = (Index(None, "part_id"),)

    signal: Mapped[str] = mapped_column(primary_key=True)
    part_id: Mapped[int] = mapped_column(ForeignKey("part.part_id"), primary_key=True)
    value: Mapped[float]


class SignalStat(Base):
    __tablename__ = "signal_stat"

    signal: Mapped[str] = mapped_column(primary_key=True)
    missing: Mapped[float]
    distinct: Mapped[int]
    # The usual level and spread among passed parts.
    passed_median: Mapped[float | None]
    passed_spread: Mapped[float | None]
    # Empty for signals that never change.
    effect: Mapped[float | None]
    effect_q: Mapped[float | None]
    time_correlation: Mapped[float | None]
    time_q: Mapped[float | None]


class SignalPeriod(Base):
    __tablename__ = "signal_period"

    signal: Mapped[str] = mapped_column(ForeignKey("signal_stat.signal"), primary_key=True)
    period: Mapped[int] = mapped_column(ForeignKey("period.period"), primary_key=True)
    low: Mapped[float | None]
    median: Mapped[float | None]
    high: Mapped[float | None]
    missing: Mapped[float]
    # Distance from everything before. Empty in the first period, and for signals not yet seen.
    shift_index: Mapped[float | None]
    shifted: Mapped[bool | None]
    # The same index on readings alone, and whether the signal was measured more or less often.
    readings_index: Mapped[float | None]
    readings_shifted: Mapped[bool | None]
    measuring_changed: Mapped[bool | None]
    # Level and spread of passed parts from earlier periods only.
    usual_level: Mapped[float | None]
    usual_spread: Mapped[float | None]


class Analysis(Base):
    """A result that is always read whole, such as the families of signals."""

    __tablename__ = "analysis"

    name: Mapped[str] = mapped_column(primary_key=True)
    content: Mapped[dict[str, Any]] = mapped_column(JSONB)


class Capacity(Base):
    """Failures found for each number of inspections, for each group of parts."""

    __tablename__ = "capacity"

    scored_by: Mapped[str] = mapped_column(ForeignKey("model_health.scored_by"), primary_key=True)
    inspected: Mapped[int] = mapped_column(primary_key=True)
    expected_found: Mapped[float]
    found_at_random: Mapped[float]
    actually_found: Mapped[int]


class DriftStat(Base):
    __tablename__ = "drift_stat"

    period: Mapped[int] = mapped_column(ForeignKey("period.period"), primary_key=True)
    parts: Mapped[int]
    shifted: Mapped[int]
    compared: Mapped[int]
    worst: Mapped[list[str]] = mapped_column(ARRAY(String))


class ModelRun(Base):
    """The model whose scores are loaded, with its published results."""

    __tablename__ = "model_run"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    model: Mapped[str]
    calibrated: Mapped[bool]
    commit: Mapped[str]
    data_sha256: Mapped[str]
    record: Mapped[dict[str, Any]] = mapped_column(JSONB)
    loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ModelHealth(Base):
    __tablename__ = "model_health"

    scored_by: Mapped[str] = mapped_column(primary_key=True)
    position: Mapped[int] = mapped_column(SmallInteger)
    parts: Mapped[int]
    failures: Mapped[int]
    predicted_rate: Mapped[float]
    actual_rate: Mapped[float]
    roc_auc: Mapped[float]
    roc_auc_low: Mapped[float]
    roc_auc_high: Mapped[float]


class PartScore(Base):
    """Risk from a model fitted only on earlier parts. The earliest parts have none."""

    __tablename__ = "part_score"
    __table_args__ = (
        CheckConstraint("risk between 0 and 1", name="risk_is_a_probability"),
        Index(None, "scored_by", "risk_rank", unique=True),
    )

    part_id: Mapped[int] = mapped_column(ForeignKey("part.part_id"), primary_key=True)
    scored_by: Mapped[str] = mapped_column(ForeignKey("model_health.scored_by"))
    risk: Mapped[float]
    raw_score: Mapped[float]
    base_value: Mapped[float]
    risk_rank: Mapped[int]


class PartExplanation(Base):
    __tablename__ = "part_explanation"

    part_id: Mapped[int] = mapped_column(ForeignKey("part_score.part_id"), primary_key=True)
    position: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    signal: Mapped[str] = mapped_column(ForeignKey("signal_stat.signal"))
    contribution: Mapped[float]


class Record(Base):
    """What people write down. Never cleared by a load, and removed only from view."""

    __tablename__ = "record"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    kind: Mapped[str] = mapped_column(index=True)
    title: Mapped[str]
    # What it is about, such as "signal:S060". Not a foreign key, because a load replaces those.
    about: Mapped[str | None] = mapped_column(index=True)
    status: Mapped[str]
    content: Mapped[dict[str, Any]] = mapped_column(JSONB)
    version: Mapped[int]
    by: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class History(Base):
    """Every change to a record. A trigger refuses to alter or delete rows."""

    __tablename__ = "history"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    record_id: Mapped[int] = mapped_column(ForeignKey("record.id"), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    by: Mapped[str]
    action: Mapped[str]
    after: Mapped[dict[str, Any]] = mapped_column(JSONB)


class Account(Base):
    """Only used with sign-in on."""

    __tablename__ = "account"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    role: Mapped[str]
    password: Mapped[str]


class SignedIn(Base):
    __tablename__ = "signed_in"

    token: Mapped[str] = mapped_column(primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("account.id", ondelete="CASCADE"))
    until: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Dataset(Base):
    """A table of parts from somewhere else, kept on this computer with its monitoring."""

    __tablename__ = "dataset"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    name: Mapped[str]
    origin: Mapped[str]
    status: Mapped[str]
    detail: Mapped[str]
    mapping: Mapped[dict[str, Any]] = mapped_column(JSONB)
    notes: Mapped[list[str]] = mapped_column(JSONB)
    # The parts as Parquet. At most 20,000 parts, so the database holds it easily.
    table: Mapped[bytes] = mapped_column(LargeBinary)
    parts: Mapped[int] = mapped_column(default=0)
    result: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    late: Mapped[int]
    repeated: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class FactoryRun(Base):
    """A run of the virtual factory, or a round of the gym. The truth stays hidden until asked."""

    __tablename__ = "factory_run"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    kind: Mapped[str]
    seed: Mapped[int]
    dataset_id: Mapped[int | None]
    truth: Mapped[dict[str, Any]] = mapped_column(JSONB)
    # For the gym: the tests spent, the answer and its score.
    state: Mapped[dict[str, Any]] = mapped_column(JSONB)
    by: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    revealed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Forecast(Base):
    """A sealed forecast. A trigger refuses to alter or delete rows."""

    __tablename__ = "forecast"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    sealed: Mapped[dict[str, Any]] = mapped_column(JSONB)
    previous: Mapped[str]
    hash: Mapped[str] = mapped_column(unique=True)
    by: Mapped[str]
    made_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ForecastOutcome(Base):
    """What happened. Kept apart, so that a forecast never changes. Also append-only."""

    __tablename__ = "forecast_outcome"

    forecast_id: Mapped[int] = mapped_column(ForeignKey("forecast.id"), primary_key=True)
    happened: Mapped[bool]
    by: Mapped[str]
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


# A load replaces every other table.
WRITTEN_BY_PEOPLE = (
    "scenario", "record", "history", "account", "signed_in", "dataset",
    "factory_run", "forecast", "forecast_outcome",
)  # fmt: skip


class Scenario(Base):
    """A saved simulation. The only table users write to, and never cleared by a load."""

    __tablename__ = "scenario"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    assumptions: Mapped[dict[str, Any]] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
