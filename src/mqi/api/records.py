"""What people write down: notes, cases, workspaces, approved stretches and report editions.

One table holds them all. Each kind has its own shape, checked here, and every change is kept in
a history that the database refuses to alter.
"""

from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from mqi.api import errors, people, report
from mqi.api import models as m
from mqi.api.deps import Db, active_run
from mqi.db import tables as t

router = APIRouter(prefix="/api", tags=["workbench"])
About = Annotated[
    str, Field(pattern=r"^(signal:S\d{3}|part:\d{1,10}|period:\d{1,4}|event:\d{1,4})$")
]
Line = Annotated[str, Field(min_length=1, max_length=300, pattern=m.PLAIN_TEXT)]
# Long text may hold line breaks and tabs, but no other control characters.
Text = Annotated[str, Field(max_length=4000, pattern=r"^[^\x00-\x08\x0b-\x1f]*$")]
Address = Annotated[str, Field(pattern=r"^/[^/\\\x00-\x1f][^\\\x00-\x1f]{0,1500}$")]
Kind = Literal["note", "case", "workspace", "stretch", "edition"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Note(Strict):
    kind: Literal["note"] = "note"
    text: Text


class EvidenceItem(Strict):
    title: Line
    address: Address
    summary: Text = ""


class Explanation(Strict):
    """A person's idea of why, and what would count against it. Never the product's."""

    text: Line
    against: Text = ""
    standing: Literal["open", "ruled out", "supported"] = "open"


class Action(Strict):
    text: Line
    done: bool = False


class Case(Strict):
    kind: Literal["case"] = "case"
    question: Line
    evidence: list[EvidenceItem] = Field(default=[], max_length=50)
    explanations: list[Explanation] = Field(default=[], max_length=20)
    actions: list[Action] = Field(default=[], max_length=50)
    decision: Text = ""
    # The signals of the event it began with, so that later events can be compared with it even
    # after the results have been built again.
    signature: list[Annotated[str, Field(pattern=r"^S\d{3}$")]] = Field(default=[], max_length=600)


class View(Strict):
    title: Line
    address: Address


class Workspace(Strict):
    kind: Literal["workspace"] = "workspace"
    views: list[View] = Field(max_length=30)


class AcceptedStretch(Strict):
    """A stretch of production that someone accepts as normal."""

    kind: Literal["stretch"] = "stretch"
    first: int = Field(ge=1, le=2**31 - 1)
    last: int = Field(ge=1, le=2**31 - 1)
    reason: Text = ""


class ReportTable(Strict):
    head: list[str]
    rows: list[list[str]]


class ReportSection(Strict):
    key: str
    title: str
    lines: list[str]
    table: ReportTable | None = None


class Edition(Strict):
    """A report as it was on one day. It cannot be changed afterwards."""

    kind: Literal["edition"] = "edition"
    period: int
    version: str
    data_sha256: str
    sections: list[ReportSection]
    changed: list[str] = Field(description="What differs from the edition before it")


Content = Annotated[
    Note | Case | Workspace | AcceptedStretch | Edition, Field(discriminator="kind")
]  # fmt: skip
Writable = Annotated[Note | Case | Workspace | AcceptedStretch, Field(discriminator="kind")]


class RecordRequest(Strict):
    title: Line
    about: About | None = None
    status: Literal["open", "closed"] = "open"
    content: Writable


class RecordUpdate(RecordRequest):
    version: int = Field(description="The version this change was made from")


class Record(m.Response):
    id: int
    kind: Kind
    title: str
    about: str | None
    status: Literal["open", "closed"]
    content: Content
    version: int
    created_at: datetime
    updated_at: datetime
    by: str = Field(description="Empty unless sign-in is on")


class Change(m.Response):
    at: datetime
    by: str
    action: Literal["created", "changed", "removed"]
    version: int
    title: str
    status: str


class EditionRequest(Strict):
    period: int = Field(ge=0, le=1000)
    sections: list[Literal["failures", "shifts", "events", "cases", "notes", "limits"]] = Field(
        min_length=1
    )


@router.get("/records")
def records(
    db: Db,
    kind: Kind | None = None,
    about: Annotated[str | None, Query(max_length=40, pattern=m.PLAIN_TEXT)] = None,
    status: Literal["open", "closed"] | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
) -> list[Record]:
    """Everything written down that matches, latest change first."""
    query = select(t.Record).where(t.Record.removed_at.is_(None))
    if kind:
        query = query.where(t.Record.kind == kind)
    if about:
        query = query.where(t.Record.about == about)
    if status:
        query = query.where(t.Record.status == status)
    rows = db.scalars(query.order_by(t.Record.updated_at.desc(), t.Record.id.desc()).limit(limit))
    return [Record.model_validate(row) for row in rows]


@router.get("/records/{record_id}")
def one_record(db: Db, record_id: int) -> Record:
    """One note, case, workspace, stretch or edition."""
    return Record.model_validate(_find(db, record_id))


@router.get("/records/{record_id}/history")
def record_history(db: Db, record_id: int) -> list[Change]:
    """Every change, latest first. It stays after the record is removed."""
    rows = db.scalars(
        select(t.History).where(t.History.record_id == record_id).order_by(t.History.id.desc())
    ).all()
    if not rows:
        raise errors.problem(404, f"There is no record {record_id}.")
    return [
        Change(
            at=row.at, by=row.by, action=row.action,  # type: ignore[arg-type]
            version=row.after["version"], title=row.after["title"], status=row.after["status"],
        )
        for row in rows
    ]  # fmt: skip


@router.post("/records", status_code=201)
def write_record(db: Db, who: people.Writer, request: RecordRequest) -> Record:
    """Write something down."""
    _check(request, who)
    row = t.Record(
        kind=request.content.kind,
        title=request.title,
        about=request.about,
        status=request.status,
        content=request.content.model_dump(),
        version=1,
        by=who.name,
    )
    db.add(row)
    return _keep(db, row, who, "created")


@router.put("/records/{record_id}")
def change_record(db: Db, who: people.Writer, record_id: int, request: RecordUpdate) -> Record:
    """Change it, unless someone else has changed it since it was read."""
    row = _find(db, record_id)
    if row.kind == "edition":
        raise errors.problem(409, "An edition cannot be changed. Publish another one.")
    if row.version != request.version:
        raise errors.problem(409, "Someone changed this meanwhile. Load it again first.")
    if row.kind != request.content.kind:
        raise errors.problem(422, "A record cannot become another kind.")
    _check(request, who, was=row.status)
    row.title, row.about, row.status = request.title, request.about, request.status
    row.content = request.content.model_dump()
    row.version += 1
    row.by = who.name
    return _keep(db, row, who, "changed")


@router.delete("/records/{record_id}", status_code=204)
def remove_record(db: Db, who: people.Writer, record_id: int) -> None:
    """Take it out of every list. Its history stays."""
    row = _find(db, record_id)
    row.removed_at = func.now()
    row.version += 1
    _keep(db, row, who, "removed")


@router.post("/editions", status_code=201)
def publish_edition(db: Db, who: people.Writer, request: EditionRequest) -> Record:
    """Fix a report as it is now, and say what differs from the one before it."""
    run = active_run(db)
    sections = report.compose(db, request.period, list(request.sections))
    earlier = db.scalar(
        select(t.Record)
        .where(t.Record.kind == "edition", t.Record.removed_at.is_(None))
        .order_by(t.Record.id.desc())
        .limit(1)
    )
    content = Edition(
        period=request.period,
        version=report.VERSION,
        data_sha256=run.data_sha256,
        sections=[ReportSection.model_validate(s) for s in sections],
        changed=report.differences(earlier.content["sections"] if earlier else None, sections),
    )
    row = t.Record(
        kind="edition",
        title=f"Period {request.period + 1} report",
        about=f"period:{request.period}",
        status="closed",
        content=content.model_dump(),
        version=1,
        by=who.name,
    )
    db.add(row)
    return _keep(db, row, who, "created")


def _find(db: Session, record_id: int) -> t.Record:
    row = db.get(t.Record, record_id) if 0 < record_id < 2**31 else None
    if row is None or row.removed_at is not None:
        raise errors.problem(404, f"There is no record {record_id}.")
    return row


def _check(request: RecordRequest, who: people.Person, was: str = "open") -> None:
    content = request.content
    if isinstance(content, AcceptedStretch):
        if content.last - content.first < 39:
            raise errors.problem(422, "A stretch needs at least 40 parts.")
        who.must_approve("accept a stretch as normal")
    if isinstance(content, Case) and request.status != was:
        if request.status == "closed" and not content.decision.strip():
            raise errors.problem(422, "Write down the decision before closing the case.")
        who.must_approve("close or reopen a case")


def _keep(db: Session, row: t.Record, who: people.Person, action: str) -> Record:
    """The record and its history are saved together or not at all."""
    db.flush()
    db.refresh(row)
    after: dict[str, Any] = {
        "title": row.title, "about": row.about, "status": row.status,
        "version": row.version, "content": row.content,
    }  # fmt: skip
    db.add(t.History(record_id=row.id, by=who.name, action=action, after=after))
    db.commit()
    return Record.model_validate(row)
