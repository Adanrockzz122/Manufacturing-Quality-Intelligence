"""An assistant that answers by running the product's own analyses, with no language model.

It recognises a few kinds of question, quotes only numbers the API holds, links every number to
where it came from, and says what the data cannot say. It never explains why something failed:
asked why, it says that this cannot be answered from records, and where to start instead.
"""

import re
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Body
from pydantic import Field

from mqi.api import models as m
from mqi.api.deps import Db, active_run, document
from mqi.db import tables as t

router = APIRouter(prefix="/api", tags=["assistant"])

MONTHS = {
    name: number
    for number, names in enumerate(
        [("jan", "january"), ("feb", "february"), ("mar", "march"), ("apr", "april"), ("may",),
         ("jun", "june"), ("jul", "july"), ("aug", "august"), ("sep", "sept", "september"),
         ("oct", "october"), ("nov", "november"), ("dec", "december")],
        start=1,
    )
    for name in names
}  # fmt: skip
WHY = re.compile(r"\b(why|cause[sd]?|because|reason|root|explain)\b", re.IGNORECASE)
SIGNAL = re.compile(r"\bS\d{3}\b", re.IGNORECASE)
DAY = re.compile(r"\b(?:(\d{1,2})\s+([a-z]+)|([a-z]+)\s+(\d{1,2}))\b", re.IGNORECASE)
PART_OF_MONTH = re.compile(r"\b(early|mid|late)\s+([a-z]+)\b", re.IGNORECASE)
NEVER_SAYS = ("because", "caused", "due to", "led to", "the reason")
CANNOT = "This product does not say why a part failed. SECOM records no causes, only readings."


class Receipt(m.Response):
    claim: str
    value: str
    source: str = Field(description="The API address the value came from")
    view: str = Field(description="The screen that shows it")


class Answer(m.Response):
    question: str
    kind: str
    answer: list[str]
    receipts: list[Receipt]
    cannot_say: list[str]


def _day(question: str, year: int) -> tuple[datetime, int] | None:
    """A date named in the question, and how many days either side it covers."""
    found = PART_OF_MONTH.search(question)
    if found and found[2].lower() in MONTHS:
        middle = {"early": 5, "mid": 15, "late": 25}[found[1].lower()]
        return datetime(year, MONTHS[found[2].lower()], middle), 6
    for match in DAY.finditer(question):
        day, month = (match[1], match[2]) if match[1] else (match[4], match[3])
        if month.lower() in MONTHS and 1 <= int(day) <= 31:
            return datetime(year, MONTHS[month.lower()], int(day)), 7
    for word in re.findall(r"[a-z]+", question.lower()):
        if word in MONTHS and word != "may":
            return datetime(year, MONTHS[word], 15), 16
    return None


def _short(date: str) -> str:
    return datetime.fromisoformat(date).strftime("%d %b %Y").lstrip("0")


def ask(db: Db, question: str) -> Answer:
    """Answer one question from the product's own results."""
    events = document(db, "events")
    year = datetime.fromisoformat(events["events"][0]["date"]).year if events["events"] else 2008
    if WHY.search(question):
        return Answer(
            question=question, kind="why", answer=[CANNOT, (
                "What the records can show is what changed, and when. Ask what changed around a "
                "date, or about one signal. To test a suspected cause, the Causal readiness "
                "screen lists what would have to be recorded, or tried on purpose."
            )], receipts=[], cannot_say=[CANNOT],
        )  # fmt: skip
    signals = sorted({s.upper() for s in SIGNAL.findall(question)})
    if signals:
        return _signal(db, question, signals[0])
    if re.search(r"\b(model|predict|risk|score)", question, re.IGNORECASE):
        return _model(db, question)
    if re.search(r"\bfail", question, re.IGNORECASE) and not _day(question, year):
        return _failures(db, question)
    return _changes(db, question, events, _day(question, year))


def _changes(
    db: Db, question: str, events: dict[str, Any], around: tuple[datetime, int] | None
) -> Answer:
    chosen = events["events"]
    if around:
        date, days = around
        chosen = [e for e in chosen if abs((datetime.fromisoformat(e["date"]) - date).days) <= days]
    monitor = document(db, "failure_monitor")
    alarms = monitor["alarms"]
    if around:
        alarms = [
            a
            for a in alarms
            if abs((datetime.fromisoformat(a["date"]) - around[0]).days) <= around[1]
        ]
    receipts = [
        Receipt(
            claim=f"Changes gathered around {_short(e['date'])}",
            value=f"{e['families']} families, where {e['limit']} would be unusual",
            source="/api/events",
            view=f"/changes/{e['event']}",
        )
        for e in chosen
    ] + [
        Receipt(
            claim=f"Failure rate alarm, {a['direction']}",
            value=f"from part {a['part']}, {_short(a['date'])}",
            source="/api/failure-monitor",
            view="/changes",
        )
        for a in alarms
    ]
    where = f"within {around[1]} days of {around[0]:%d %B}" if around else "in the whole record"
    if not chosen and not alarms:
        text = [
            f"Nothing stood out {where}: no date gathered more changes than chance would, "
            "and the failure rate raised no alarm."
        ]
    else:
        text = [
            f"{where.capitalize()}, {len(chosen)} dates gathered more changes in readings "
            f"than chance would, and the failure rate raised {len(alarms)} alarms."
        ]
    return Answer(
        question=question, kind="changes", answer=text, receipts=receipts,
        cannot_say=[
            "Whether these changes made parts fail. Signals that moved together share a date, "
            "not necessarily a cause.",
            CANNOT,
        ],
    )  # fmt: skip


def _signal(db: Db, question: str, signal: str) -> Answer:
    onsets = document(db, "onsets")["signals"].get(signal, [])
    stat = db.get(t.SignalStat, signal)
    if stat is None:
        return Answer(
            question=question, kind="signal", answer=[f"There is no signal {signal}."],
            receipts=[], cannot_say=[],
        )  # fmt: skip
    receipts = [
        Receipt(
            claim=f"{signal} changed",
            value=f"around {_short(o['date'])}, between {_short(o['date_low'])} and "
            f"{_short(o['date_high'])}",
            source=f"/api/onsets/{signal}",
            view=f"/signals?signal={signal}#signal",
        )
        for o in onsets
    ]
    linked = stat.effect_q is not None and stat.effect_q < m.LINKED_Q
    text = [
        f"{signal} changed {len(onsets)} times that could be dated."
        if onsets
        else f"{signal} has no change that could be dated."
    ]
    if linked:
        text.append(
            f"Failed parts had different readings of {signal} than passed parts, but the "
            "difference did not last: it is history, not a warning sign."
        )
        receipts.append(
            Receipt(
                claim=f"{signal} differed in failed parts",
                value=f"adjusted p {stat.effect_q:.3g}",
                source=f"/api/signals/{signal}",
                view=f"/signals?signal={signal}#signal",
            )
        )
    return Answer(
        question=question, kind="signal", answer=text, receipts=receipts,
        cannot_say=["What the signal measures. SECOM's signals are anonymised.", CANNOT],
    )  # fmt: skip


def _failures(db: Db, question: str) -> Answer:
    monitor = document(db, "failure_monitor")
    receipts = [
        Receipt(
            claim="The failure rate changed",
            value=f"from {c['before']:.1%} to {c['after']:.1%}, around {_short(c['date'])}",
            source="/api/failure-monitor",
            view="/changes",
        )
        for c in monitor["changes"]
    ]
    return Answer(
        question=question, kind="failures",
        answer=[f"The failure rate changed {len(monitor['changes'])} times that could be dated, "
                f"and raised {len(monitor['alarms'])} alarms."],
        receipts=receipts,
        cannot_say=["Which failures had a shared cause.", CANNOT],
    )  # fmt: skip


def _model(db: Db, question: str) -> Answer:
    holdout = active_run(db).record["holdout"]["chosen"]
    auc = holdout["roc_auc"]
    return Answer(
        question=question, kind="model",
        answer=["The risk score is experimental. On later production it could not be shown to "
                "rank failures better than chance."],
        receipts=[Receipt(
            claim="ROC-AUC on later production", value=f"{auc['value']:.2f} "
            f"({auc['low']:.2f} to {auc['high']:.2f})", source="/api/model", view="/model",
        )],
        cannot_say=["Whether any single part will fail."],
    )  # fmt: skip


@router.post("/ask")
def ask_route(
    db: Db, question: Annotated[str, Body(embed=True, min_length=2, max_length=300)]
) -> Answer:
    """Answer a question with the product's own results, each with its source."""
    return ask(db, question)
