"""Compose a report from stored results, in fixed sentences tied to their values."""

from importlib.metadata import version
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from mqi.api import errors
from mqi.api.deps import active_run, document
from mqi.db import tables as t

VERSION = version("mqi")
LIMITS = [
    "A shift is not a fault, and no shift here is known to cause failures.",
    "Signals are anonymous. Their names are column positions.",
    "Signals that differed in failed parts early on did not keep differing.",
    "This is semiconductor data from one line in 2008. It is not aerospace data.",
]


def _day(value: Any) -> str:
    return f"{value.day} {value:%b %Y}"


def compose(db: Session, period: int, wanted: list[str]) -> list[dict[str, Any]]:
    row = db.get(t.Period, period)
    if row is None:
        raise errors.problem(404, f"There is no period {period}.")
    makers = {
        "failures": _failures,
        "shifts": _shifts,
        "events": _events,
        "cases": _cases,
        "notes": _notes,
        "limits": lambda *_: {"title": "Limits", "lines": LIMITS},
    }
    return [{"key": key, "table": None, **makers[key](db, row)} for key in wanted]


def _failures(db: Session, row: t.Period) -> dict[str, Any]:
    rows = db.scalars(select(t.Period).order_by(t.Period.period)).all()
    return {
        "title": "Failures",
        "lines": [
            f"{row.failures} of {row.parts} parts failed from {_day(row.start)} to "
            f"{_day(row.end)}: {row.rate:.1%}, with a 95% interval of {row.low:.1%} to "
            f"{row.high:.1%}."
        ],
        "table": {
            "head": ["Period", "Parts", "Failed", "Rate", "95% interval"],
            "rows": [
                [
                    f"Period {p.period + 1}",
                    str(p.parts),
                    str(p.failures),
                    f"{p.rate:.1%}",
                    f"{p.low:.1%} to {p.high:.1%}",
                ]
                for p in rows
                if p.period <= row.period
            ],
        },
    }


def _shifts(db: Session, row: t.Period) -> dict[str, Any]:
    if row.period == 0:
        return {"title": "Shifts", "lines": ["Nothing came before this period to compare with."]}
    cells = db.scalars(
        select(t.SignalPeriod)
        .where(t.SignalPeriod.period == row.period, t.SignalPeriod.shifted.is_(True))
        .order_by(t.SignalPeriod.shift_index.desc(), t.SignalPeriod.signal)
    ).all()
    expected = next(
        (e for e in active_run(db).record["shifts_expected"] if e["period"] == row.period), None
    )
    usual = (
        f" Scattered stretches of the same length had {expected['expected']:.0f} "
        f"({expected['expected_low']:.0f} to {expected['expected_high']:.0f})."
        if expected
        else ""
    )
    moved = sum(bool(c.readings_shifted) for c in cells)
    return {
        "title": "Shifts",
        "lines": [
            f"{len(cells)} signals moved away from everything before.{usual}",
            f"The readings of {moved} of them moved by themselves.",
        ],
        "table": {
            "head": ["Signal", "Shift index", "Not measured"],
            "rows": [[c.signal, f"{c.shift_index:.2f}", f"{c.missing:.1%}"] for c in cells[:10]],
        },
    }


def _events(db: Session, row: t.Period) -> dict[str, Any]:
    found = [
        e
        for e in document(db, "events")["events"]
        if row.start.isoformat() <= e["date"] <= row.end.isoformat()
    ]
    lines = [
        f"Around part {e['part']}: the readings of {len(e['readings'])} signals changed, in "
        f"{e['families']} separate groups where {e['limit']} are needed to stand out."
        for e in found
    ]
    return {"title": "Dates that stand out", "lines": lines or ["None in this period."]}


def _written(db: Session, kind: str) -> list[t.Record]:
    query = select(t.Record).where(
        t.Record.kind == kind, t.Record.status == "open", t.Record.removed_at.is_(None)
    )
    return list(db.scalars(query.order_by(t.Record.id)))


def _cases(db: Session, row: t.Period) -> dict[str, Any]:
    del row
    lines = [
        f"{case.title}: {len(case.content['evidence'])} pieces of evidence, "
        f"{sum(not a['done'] for a in case.content['actions'])} actions to do."
        for case in _written(db, "case")
    ]
    return {"title": "Open cases", "lines": lines or ["None."]}


def _notes(db: Session, row: t.Period) -> dict[str, Any]:
    del row
    lines = [f"{note.title}: {note.content['text']}" for note in _written(db, "note")]
    return {"title": "Open notes", "lines": lines or ["None."]}


def differences(before: list[dict[str, Any]] | None, now: list[dict[str, Any]]) -> list[str]:
    """Sentences that are new or gone, by section."""
    if before is None:
        return ["This is the first edition."]
    old = {s["key"]: s for s in before}
    changes = []
    for section in now:
        earlier = old.get(section["key"])
        if earlier is None:
            changes.append(f"{section['title']}: new in this edition.")
            continue
        changes += [
            f"{section['title']}: {line}"
            for line in section["lines"]
            if line not in earlier["lines"]
        ]
        changes += [
            f"{section['title']}, no longer said: {line}"
            for line in earlier["lines"]
            if line not in section["lines"]
        ]
    return changes or ["Nothing differs from the edition before."]
