"""A validation dossier for each model or monitor: purpose, data, tests, limits, changes and
sign-offs, with the gaps listed first. It claims to meet no named standard: that would need
someone qualified to check it.
"""

from importlib.metadata import version
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Path
from pydantic import Field
from sqlalchemy import select

from mqi.api import models as m
from mqi.api.deps import Db, active_run, document
from mqi.db import tables as t

router = APIRouter(prefix="/api", tags=["dossier"])
Subject = Literal["model", "change-dating", "events", "failure-monitor", "whole-process"]

ABOUT: dict[str, dict[str, Any]] = {
    "model": {
        "title": "Experimental risk score",
        "purpose": "Rank parts by how likely they are to fail, to suggest which to inspect first.",
        "method": "Calibrated LightGBM on 590 signals, chosen by repeated validation on "
        "development parts. See docs/MODEL_CARD.md.",
        "claims": ["development-skill", "later-skill", "calibrated-later", "simple-model"],
        "limits": [
            "Only 104 parts failed, so every result has a wide interval.",
            "On later production its ranking could not be told apart from chance.",
            "Refitting moves most parts' ranks by more than half the queue.",
        ],
        "later_check": True,
    },
    "change-dating": {
        "title": "Dating changes in signals",
        "purpose": "Say when a signal changed, with a range of dates.",
        "method": "Rank CUSUM with reorderings of runs of 28 parts. See docs/ANALYTICS.md.",
        "claims": ["better-method"],
        "limits": ["A slow drift is dated less sharply than a step."],
        "later_check": False,
    },
    "events": {
        "title": "Dates on which many families changed",
        "purpose": "Find dates when more families of signals changed than chance would.",
        "method": "Dated changes gathered by date and compared with random scatters.",
        "claims": ["events", "periods-differ"],
        "limits": ["Two events in one record of four months: too few to say how often they recur."],
        "later_check": False,
    },
    "failure-monitor": {
        "title": "Failure rate monitor",
        "purpose": "Raise an alarm when the failure rate moves away from usual.",
        "method": "CUSUM on failures, learning the usual rate again after each alarm.",
        "claims": [],
        "limits": ["Failures are rare, so an alarm comes weeks after a change."],
        "later_check": False,
    },
    "whole-process": {
        "title": "Whole-process monitor",
        "purpose": "Flag parts unlike the usual process across all signals at once.",
        "method": "Ledoit-Wolf covariance, with limits set on left-out runs of parts.",
        "claims": ["whole-process"],
        "limits": ["Its limits were set on SECOM's own early parts."],
        "later_check": False,
    },
}


class Section(m.Response):
    heading: str
    lines: list[str]


class Dossier(m.Response):
    subject: Subject
    title: str
    gaps: list[str] = Field(description="What is missing, listed first")
    sections: list[Section]
    standard: str = Field(description="The standard it claims to meet: none")


@router.get("/dossier/{subject}")
def dossier(db: Db, subject: Annotated[Subject, Path()]) -> Dossier:
    """Everything known about one model or monitor, with what is missing first."""
    about = ABOUT[subject]
    run = active_run(db)
    claims = [c for c in document(db, "ledger")["claims"] if c["id"] in about["claims"]]
    signed = db.scalars(
        select(t.Record).where(
            t.Record.kind == "case",
            t.Record.about == f"dossier:{subject}",
            t.Record.removed_at.is_(None),
        )
    ).all()
    gaps = []
    if not claims:
        gaps.append("No recorded test of this in the claims ledger.")
    if not about["later_check"]:
        gaps.append("No check on later production.")
    if not any(c.get("planned") for c in claims):
        gaps.append("No test of it was planned and committed before it was run.")
    if not signed:
        gaps.append("No one has signed it off. A case about this dossier would record that.")
    gaps.append("Not reviewed by anyone qualified against a named standard.")
    return Dossier(
        subject=subject,
        title=about["title"],
        gaps=gaps,
        sections=[
            Section(heading="Purpose", lines=[about["purpose"]]),
            Section(
                heading="Data",
                lines=[
                    "SECOM, semiconductor production data, McCann and Johnston (2008), "
                    "UCI Machine Learning Repository, CC BY 4.0.",
                    f"File checksum {run.data_sha256}.",
                ],
            ),
            Section(heading="Method", lines=[about["method"]]),
            Section(
                heading="Tests",
                lines=[
                    f"{c['claim']}. {c['test']}. Result: {c['result']}. Status: {c['status']}."
                    + (f" Planned in {c['planned']}." if c.get("planned") else "")
                    for c in claims
                ]
                or ["None recorded."],
            ),
            Section(heading="Limits", lines=about["limits"]),
            Section(
                heading="Changes",
                lines=[f"Product version {version('mqi')}, commit {run.commit}."],
            ),
            Section(
                heading="Sign-offs",
                lines=[f"{r.title}, {r.status}, by {r.by}" for r in signed] or ["None."],
            ),
        ],
        standard="None. This dossier is not a claim of meeting any standard.",
    )
