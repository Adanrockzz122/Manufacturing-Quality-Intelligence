"""Check a parts table and report problems.

An error means the table cannot be trusted and must not be used. A warning means
something a person should know about. Signals are anonymised, so anything that might
be normal for an unknown measurement is a warning.
"""

from collections.abc import Callable, Iterator
from dataclasses import dataclass
from enum import StrEnum

import pandas as pd

from mqi.data.columns import FAILED, PART_ID, SIGNALS, TESTED_AT
from mqi.data.schema import structure_problems

MOSTLY_EMPTY = 0.5
SPARSE_PART = 0.2
LONG_GAP = pd.Timedelta(days=1)


class Severity(StrEnum):
    ERROR = "error"
    WARNING = "warning"


@dataclass(frozen=True)
class Finding:
    severity: Severity
    rule: str
    message: str
    affected: tuple[str, ...] = ()


@dataclass(frozen=True)
class Report:
    n_parts: int
    findings: tuple[Finding, ...]

    @property
    def ok(self) -> bool:
        return all(f.severity is not Severity.ERROR for f in self.findings)

    def __str__(self) -> str:
        errors = sum(f.severity is Severity.ERROR for f in self.findings)
        lines = [
            f"Validation {'passed' if self.ok else 'FAILED'}: {self.n_parts} parts, "
            f"{errors} error(s), {len(self.findings) - errors} warning(s)"
        ]
        for finding in self.findings:
            lines.append(f"  {finding.severity}: {finding.message}")
            if finding.affected:
                shown = ", ".join(finding.affected[:8])
                more = len(finding.affected) - 8
                lines.append(f"    {shown}{f' and {more} more' if more > 0 else ''}")
        return "\n".join(lines)


def validate(parts: pd.DataFrame) -> Report:
    """Run every rule. Later rules need a sound structure, so they wait for it."""
    structure = tuple(
        Finding(Severity.ERROR, "structure", problem) for problem in structure_problems(parts)
    )
    if structure:
        return Report(len(parts), structure)
    return Report(len(parts), tuple(finding for rule in RULES for finding in rule(parts)))


def _outcomes(parts: pd.DataFrame) -> Iterator[Finding]:
    if parts[FAILED].nunique() < 2:
        yield Finding(
            Severity.ERROR, "outcomes", "the table needs both passed and failed parts to be useful"
        )


def _time_order(parts: pd.DataFrame) -> Iterator[Finding]:
    backwards = int((parts[TESTED_AT].diff() < pd.Timedelta(0)).sum())
    if backwards:
        yield Finding(
            Severity.ERROR,
            "time order",
            f"{backwards} part(s) were tested before the part above them. "
            "Row order links the two source files, so they may no longer match",
        )


def _long_gaps(parts: pd.DataFrame) -> Iterator[Finding]:
    gaps = parts[TESTED_AT].diff()
    starts = parts[TESTED_AT].shift()[gaps > LONG_GAP]
    if len(starts):
        yield Finding(
            Severity.WARNING,
            "long gaps",
            f"{len(starts)} gap(s) of more than a day between parts, the longest "
            f"{gaps.max() / pd.Timedelta(hours=1):.0f} hours. Gaps start after:",
            tuple(f"{start:%Y-%m-%d %H:%M}" for start in starts),
        )


def _empty_parts(parts: pd.DataFrame) -> Iterator[Finding]:
    share = parts[SIGNALS].isna().mean(axis=1)
    if (share == 1).any():
        yield Finding(
            Severity.ERROR,
            "empty parts",
            f"{int((share == 1).sum())} part(s) have no measurements",
            _part_names(parts.loc[share == 1, PART_ID]),
        )
    sparse = parts.loc[(share > SPARSE_PART) & (share < 1), PART_ID]
    if len(sparse):
        yield Finding(
            Severity.WARNING,
            "sparse parts",
            f"{len(sparse)} part(s) lack more than {SPARSE_PART:.0%} of their measurements",
            _part_names(sparse),
        )


def _uninformative_signals(parts: pd.DataFrame) -> Iterator[Finding]:
    signals = parts[SIGNALS]
    distinct = signals.nunique()
    missing = signals.isna().mean()
    varying = signals.loc[:, distinct > 1]
    duplicates = varying.columns[varying.T.duplicated()]
    for rule, message, names in (
        ("empty signals", "signal(s) have no values", distinct.index[distinct == 0]),
        ("constant signals", "signal(s) never change", distinct.index[distinct == 1]),
        (
            "mostly empty signals",
            f"signal(s) are missing for more than {MOSTLY_EMPTY:.0%} of parts",
            missing.index[(missing > MOSTLY_EMPTY) & (missing < 1)],
        ),
        ("duplicate signals", "signal(s) exactly repeat an earlier one", duplicates),
    ):
        if len(names):
            yield Finding(Severity.WARNING, rule, f"{len(names)} {message}", tuple(names))


def _part_names(part_ids: pd.Series) -> tuple[str, ...]:
    return tuple(f"part {part_id}" for part_id in part_ids)


RULES: tuple[Callable[[pd.DataFrame], Iterator[Finding]], ...] = (
    _outcomes,
    _time_order,
    _empty_parts,
    _long_gaps,
    _uninformative_signals,
)
