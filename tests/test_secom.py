"""Facts measured from the real dataset, quoted in docs/DATA_DICTIONARY.md.

Run with: uv run python -m mqi.data, then: uv run pytest -m secom
These fail, rather than skip, when the data is missing.
"""

import numpy as np
import pandas as pd
import pytest

from mqi.config import Settings
from mqi.data.columns import COLUMNS, FAILED, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path
from mqi.data.validate import validate

pytestmark = pytest.mark.secom


@pytest.fixture(scope="module")
def parts() -> pd.DataFrame:
    return pd.read_parquet(parts_path(Settings().data_dir))


def test_size_and_failures(parts: pd.DataFrame) -> None:
    assert list(parts.columns) == COLUMNS
    assert len(parts) == 1567
    assert parts[FAILED].sum() == 104


def test_time_order_and_period(parts: pd.DataFrame) -> None:
    tested_at = parts[TESTED_AT]
    assert tested_at.is_monotonic_increasing
    assert tested_at.iloc[0] == pd.Timestamp("2008-07-19 11:55")
    assert tested_at.iloc[-1] == pd.Timestamp("2008-10-17 06:07")


def test_failures_fall_over_time(parts: pd.DataFrame) -> None:
    thirds = [int(part.sum()) for part in np.array_split(parts[FAILED].to_numpy(), 3)]
    assert thirds == [61, 16, 27]


def test_missing_and_unusable_signals(parts: pd.DataFrame) -> None:
    signals = parts[SIGNALS]
    missing = signals.isna().mean()
    assert signals.isna().to_numpy().mean() == pytest.approx(0.0454, abs=5e-5)
    assert (missing > 0).sum() == 538
    assert (missing > 0.5).sum() == 28
    assert (signals.nunique() == 1).sum() == 116
    varying = signals.loc[:, signals.nunique() > 1]
    assert not varying.T.duplicated().any()


def test_validation_passes_with_known_warnings(parts: pd.DataFrame) -> None:
    report = validate(parts)
    assert report.ok
    assert {f.rule: len(f.affected) for f in report.findings} == {
        "sparse parts": 3,
        "long gaps": 7,
        "constant signals": 116,
        "mostly empty signals": 28,
    }
