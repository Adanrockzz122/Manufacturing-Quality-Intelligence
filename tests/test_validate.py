"""One corrupted table per rule, each reported with the right severity."""

from collections.abc import Callable
from typing import Any

import numpy as np
import pandas as pd
import pytest

from mqi.data import synthetic
from mqi.data.columns import FAILED, PART_ID, SIGNALS, TESTED_AT
from mqi.data.synthetic import synthetic_parts
from mqi.data.validate import Finding, Severity, validate

Change = Callable[[pd.DataFrame], pd.DataFrame]


@pytest.fixture
def parts() -> pd.DataFrame:
    return synthetic_parts(120)


def set_value(column: str, value: Any, row: Any = 5) -> Change:
    def change(parts: pd.DataFrame) -> pd.DataFrame:
        parts.loc[row, column] = value
        return parts

    return change


def find(parts: pd.DataFrame, rule: str) -> Finding:
    matches = [f for f in validate(parts).findings if f.rule == rule]
    assert len(matches) == 1, validate(parts)
    return matches[0]


def test_planted_weak_signals_are_warnings_only(parts: pd.DataFrame) -> None:
    report = validate(parts)
    assert report.ok
    assert {f.rule: f.affected for f in report.findings} == {
        "constant signals": (synthetic.CONSTANT,),
        "mostly empty signals": (synthetic.MOSTLY_MISSING,),
        "duplicate signals": (synthetic.DUPLICATE,),
    }


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        (lambda p: p.drop(columns="S007"), "missing ['S007']"),
        (lambda p: p.assign(extra=1), "unexpected ['extra']"),
        (lambda p: p.astype({"S007": "float32"}), "S007: dtype('float64')"),
        (lambda p: p.astype({FAILED: "int64"}), "failed: dtype('bool')"),
        (set_value("S007", np.inf), "S007: infinite value (1)"),
        (set_value(TESTED_AT, pd.NaT), "tested_at: not_nullable (1)"),
        (set_value(PART_ID, 1), "part_id: field_uniqueness"),
    ],
)
def test_broken_structure_is_an_error(parts: pd.DataFrame, change: Change, expected: str) -> None:
    report = validate(change(parts))
    assert not report.ok
    assert expected in str(report)
    assert {f.rule for f in report.findings} == {"structure"}


def test_every_structural_problem_is_listed(parts: pd.DataFrame) -> None:
    broken = set_value("S008", -np.inf)(set_value("S007", np.inf)(parts))
    assert len(validate(broken).findings) == 2


def test_single_outcome_is_an_error(parts: pd.DataFrame) -> None:
    assert find(parts.assign(failed=False), "outcomes").severity is Severity.ERROR


def test_parts_out_of_time_order_are_an_error(parts: pd.DataFrame) -> None:
    early = parts[TESTED_AT].iloc[0] - pd.Timedelta(days=1)
    assert find(set_value(TESTED_AT, early, row=60)(parts), "time order").severity is Severity.ERROR


def test_part_without_measurements_is_an_error(parts: pd.DataFrame) -> None:
    parts.loc[5, SIGNALS] = np.nan
    finding = find(parts, "empty parts")
    assert finding.severity is Severity.ERROR
    assert finding.affected == ("part 6",)


def test_sparse_part_is_a_warning(parts: pd.DataFrame) -> None:
    parts.loc[5, SIGNALS[:200]] = np.nan
    assert find(parts, "sparse parts").affected == ("part 6",)
    assert validate(parts).ok


def test_long_gap_is_a_warning(parts: pd.DataFrame) -> None:
    parts.loc[60:, TESTED_AT] += pd.Timedelta(days=3)
    finding = find(parts, "long gaps")
    assert finding.severity is Severity.WARNING
    assert finding.affected == (f"{parts[TESTED_AT].iloc[59]:%Y-%m-%d %H:%M}",)


def test_signal_without_values_is_a_warning(parts: pd.DataFrame) -> None:
    assert find(parts.assign(S007=np.nan), "empty signals").affected == ("S007",)


def test_report_shortens_long_lists(parts: pd.DataFrame) -> None:
    parts[SIGNALS[10:30]] = 1.0
    assert "and 13 more" in str(validate(parts))
