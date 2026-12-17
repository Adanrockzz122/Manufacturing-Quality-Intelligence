"""Monitoring for any table of parts: the same methods as for SECOM, without its layout.

A table needs an order in time and some numbers measured on each part. A result and traces such
as a machine or a batch are optional. Nothing here scores parts: a model would first have to be
shown to work on that data.
"""

import io
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from mqi.analytics.compare import expected_shifts
from mqi.analytics.events import dated_changes, group_events
from mqi.analytics.failures import failure_monitor
from mqi.analytics.families import families
from mqi.analytics.history import shift_kinds
from mqi.analytics.monitoring import MATERIAL_SHIFT, replay
from mqi.analytics.onsets import changes_in_readings, describe, measuring_plans
from mqi.analytics.trends import period_table, signal_by_period
from mqi.data.columns import FAILED, PART_ID, TESTED_AT
from mqi.data.periods import time_blocks
from mqi.plant.trace import in_common

MIN_PARTS = 200
MAX_PARTS = 20_000
MAX_SIGNALS = 1_000
MAX_CELLS = 4_000_000
REDRAWS = 99


class TableError(ValueError):
    """What is wrong with a table, in words for the person who brought it."""


@dataclass(frozen=True)
class Mapping:
    """Which column means what. Everything not named is left out."""

    time: str
    signals: list[str]
    result: str | None = None
    # The value of the result column that means "failed".
    failed_value: str | None = None
    part: str | None = None
    traces: list[str] = field(default_factory=list)


def read_csv(text: str) -> pd.DataFrame:
    """Every cell as text, so that nothing is guessed before the mapping is known."""
    try:
        table = pd.read_csv(
            io.StringIO(text), dtype=str, keep_default_na=False, sep=None, engine="python"
        )
    except (pd.errors.ParserError, pd.errors.EmptyDataError, ValueError) as error:
        raise TableError(f"The file could not be read as a table: {error}") from error
    if table.columns.duplicated().any() or (table.columns == "").any():
        raise TableError("Every column needs a name of its own.")
    if len(table) < 2 or len(table.columns) < 2:
        raise TableError("The table needs at least two rows and two columns.")
    return table


def as_numbers(column: pd.Series) -> pd.Series:
    text = column.str.strip()
    numbers = pd.to_numeric(text.mask(text.isin(["", "NaN", "nan", "NA", "null"])), errors="coerce")
    return numbers.mask(np.isinf(numbers))


def describe_columns(table: pd.DataFrame) -> list[dict[str, Any]]:
    """What each column could be, to help someone fill in the mapping."""
    found = []
    for name in table:
        column = table[name]
        filled = column.str.strip() != ""
        numeric = float(as_numbers(column)[filled].notna().mean()) if filled.any() else 0.0
        dates = pd.to_datetime(column[filled].head(50), errors="coerce", format="mixed")
        distinct = int(column[filled].nunique())
        kind = "empty"
        if filled.any():
            if numeric > 0.95:
                kind = "number"
            elif dates.notna().mean() > 0.95:
                kind = "time"
            else:
                kind = "text"
        found.append(
            {
                "name": str(name),
                "kind": kind,
                "distinct": distinct,
                "empty": float(1 - filled.mean()),
                "examples": column[filled].drop_duplicates().head(3).tolist(),
            }
        )
    return found


def apply_mapping(table: pd.DataFrame, mapping: Mapping) -> tuple[pd.DataFrame, list[str]]:
    """Parts in time order with the project's own column names, and what was put right."""
    used = [mapping.time, *mapping.signals, *mapping.traces]
    used += [c for c in (mapping.result, mapping.part) if c]
    missing = sorted(set(used) - set(table.columns))
    if missing:
        raise TableError(f"The table has no column called {', '.join(missing[:5])}.")
    if not mapping.signals or len(mapping.signals) > MAX_SIGNALS:
        raise TableError(f"Choose between 1 and {MAX_SIGNALS} signals.")
    if len(set(mapping.signals)) != len(mapping.signals):
        raise TableError("A signal is named twice.")
    if not MIN_PARTS <= len(table) <= MAX_PARTS:
        raise TableError(
            f"The table holds {len(table)} parts. It needs {MIN_PARTS} to {MAX_PARTS}."
        )
    if len(table) * len(mapping.signals) > MAX_CELLS:
        raise TableError("The table is too large for this computer. Choose fewer signals.")
    times = pd.to_datetime(table[mapping.time], errors="coerce", format="mixed", utc=True)
    if times.isna().any():
        row = int(np.flatnonzero(times.isna().to_numpy())[0])
        raise TableError(f"Row {row + 2} has no usable time: {table[mapping.time].iloc[row]!r}.")
    notes = []
    parts = pd.DataFrame(
        {
            PART_ID: np.arange(1, len(table) + 1),
            TESTED_AT: times.dt.tz_localize(None).astype("datetime64[us]"),
        }
    )
    if mapping.result:
        result = table[mapping.result].str.strip()
        if mapping.failed_value is None or not (result == mapping.failed_value).any():
            raise TableError(f"No part has the result {mapping.failed_value!r}.")
        if (result == "").any():
            raise TableError("Some parts have no result. Leave the column out, or complete it.")
        parts[FAILED] = (result == mapping.failed_value).to_numpy()
    else:
        parts[FAILED] = False
    values = pd.DataFrame({s: as_numbers(table[s]) for s in mapping.signals})
    lost = int(
        (values.isna() & (table[mapping.signals].apply(lambda c: c.str.strip()) != "")).sum().sum()
    )
    if lost:
        notes.append(f"{lost} readings were not numbers and count as missing.")
    if mapping.part:
        repeated = int(table[mapping.part].duplicated().sum())
        if repeated:
            notes.append(f"{repeated} rows repeat the name of an earlier part. All were kept.")
    names = table[mapping.part] if mapping.part else parts[PART_ID].astype(str)
    parts["name"] = names.to_numpy()
    everything = pd.concat([parts, values, table[mapping.traces].add_prefix("trace:")], axis=1)
    if not everything[TESTED_AT].is_monotonic_increasing:
        notes.append("The rows were not in time order, and were sorted.")
        everything = everything.sort_values(TESTED_AT, kind="stable").reset_index(drop=True)
        everything[PART_ID] = np.arange(1, len(everything) + 1)
    return everything, notes


def monitor_anything(parts: pd.DataFrame, signals: list[str], seed: int) -> dict[str, Any]:
    """Everything the Monitoring screens need for one table."""
    periods = time_blocks(len(parts))
    measured = parts[signals].notna().any()
    usable = [s for s in signals if measured[s]]
    if not usable:
        raise TableError("No signal has any reading.")
    found = replay(parts, periods, usable)
    kinds = shift_kinds(parts, usable).set_index(["signal", "period"])
    spread = signal_by_period(parts, usable).set_index(["signal", "period"])
    values = parts[usable].to_numpy(dtype=float)
    shifts = []
    for period, table in found.items():
        expected = expected_shifts(
            values, np.flatnonzero(periods < period), np.flatnonzero(periods == period), seed
        )
        shifts.append(
            {
                "period": period,
                "shifted": int(table["shifted"].sum()),
                "compared": len(table),
                "expected": None
                if expected is None
                else {"value": expected.value, "low": expected.low, "high": expected.high},
            }
        )
    last = int(periods.max())
    rows = []
    for signal in usable:
        tables = [found[p] for p in range(1, last + 1)]
        rows.append(
            {
                "signal": signal,
                "missing": float(parts[signal].isna().mean()),
                "median": [_plain(spread.loc[(signal, p), "median"]) for p in range(last + 1)],
                "shift_index": [None]
                + [_plain(t["index"][signal]) if signal in t.index else None for t in tables],
                "shifted": [False]
                + [bool(t["shifted"][signal]) if signal in t.index else False for t in tables],
                "readings_shifted": [False]
                + [bool(kinds.loc[(signal, p), "readings_shifted"]) for p in range(1, last + 1)],
                "measuring_changed": [False]
                + [bool(kinds.loc[(signal, p), "measuring_changed"]) for p in range(1, last + 1)],
            }
        )
    groups = families(parts, seed, usable)
    onsets = changes_in_readings(parts, seed, usable, REDRAWS)
    changes = dated_changes(onsets, measuring_plans(parts, seed, usable, REDRAWS), groups)
    numbers, times = parts[PART_ID].to_numpy(), parts[TESTED_AT]
    table = period_table(parts)
    has_results = bool(parts[FAILED].any())
    traces = parts.filter(like="trace:").rename(columns=lambda c: c.removeprefix("trace:"))
    return {
        "parts": len(parts),
        "first": times.iloc[0].isoformat(),
        "last": times.iloc[-1].isoformat(),
        "signals": len(signals),
        "usable": len(usable),
        "has_results": has_results,
        "threshold": MATERIAL_SHIFT,
        "periods": [
            {
                "period": int(row["period"]), "parts": int(row["parts"]),
                "failures": int(row["failures"]), "rate": float(row["rate"]),
                "low": float(row["low"]), "high": float(row["high"]),
                "start": row["start"].isoformat(), "end": row["end"].isoformat(),
            }
            for row in table.to_dict("records")
        ],
        "shifts": shifts,
        "rows": rows,
        "families": len(groups),
        "events": [
            {
                "part": int(numbers[e["position"]]),
                "date": times.iloc[e["position"]].isoformat(),
                "families": e["families"], "limit": e["limit"],
                "readings": e["readings"], "measuring": e["measuring"],
            }
            for e in group_events(changes, seed)
        ],
        "onsets": {s: [describe(c, parts) for c in found] for s, found in onsets.items()},
        "failure_monitor": failure_monitor(parts, seed) if has_results else None,
        "in_common": in_common(parts[FAILED].to_numpy(), traces)
        if has_results and len(traces.columns)
        else [],
    }  # fmt: skip


def _plain(value: Any) -> float | None:
    return None if pd.isna(value) else float(value)
