import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from mqi.data.columns import COLUMNS, FAILED, N_SIGNALS, SIGNALS, TESTED_AT, signal_name
from mqi.data.convert import ConvertError, read_archive, write_table
from mqi.data.synthetic import synthetic_parts

ROW = " ".join(["1.5"] * N_SIGNALS)
LABEL = '-1 "19/07/2008 11:55:00"'


def make_archive(folder: Path, measurements: str, labels: str) -> Path:
    path = folder / "secom.zip"
    with zipfile.ZipFile(path, "w") as files:
        files.writestr("secom.data", measurements)
        files.writestr("secom_labels.data", labels)
    return path


def as_source(table: pd.DataFrame) -> tuple[str, str]:
    """Write a parts table in SECOM's own format."""
    measurements = table[SIGNALS].to_csv(
        sep=" ", header=False, index=False, na_rep="NaN", lineterminator="\r\n"
    )
    labels = "\r\n".join(
        f'{1 if failed else -1} "{tested_at:%d/%m/%Y %H:%M:%S}"'
        for failed, tested_at in zip(table[FAILED], table[TESTED_AT], strict=True)
    )
    return measurements, labels


def test_signal_names() -> None:
    assert (SIGNALS[0], SIGNALS[-1], len(set(SIGNALS))) == ("S001", "S590", N_SIGNALS)
    for position in (0, N_SIGNALS + 1):
        with pytest.raises(ValueError, match="signal position"):
            signal_name(position)


def test_source_format_round_trip(tmp_path: Path) -> None:
    original = synthetic_parts(50)
    table = read_archive(make_archive(tmp_path, *as_source(original)))
    pd.testing.assert_frame_equal(table, original, check_dtype=False)
    assert table[SIGNALS].isna().to_numpy().any()

    write_table(table, tmp_path / "new" / "parts.parquet")
    pd.testing.assert_frame_equal(pd.read_parquet(tmp_path / "new" / "parts.parquet"), table)
    assert [p.name for p in (tmp_path / "new").iterdir()] == ["parts.parquet"]


def test_types_and_day_first_dates(tmp_path: Path) -> None:
    labels = '-1 "02/08/2008 10:00:00"\n1 "03/08/2008 10:00:00"'
    table = read_archive(make_archive(tmp_path, f"{ROW}\n{ROW}", labels))
    assert list(table.columns) == COLUMNS
    assert table[TESTED_AT].tolist() == [
        pd.Timestamp("2008-08-02 10:00"),
        pd.Timestamp("2008-08-03 10:00"),
    ]
    assert table[FAILED].tolist() == [False, True]
    assert table[FAILED].dtype == bool
    assert (table[SIGNALS].dtypes == np.float64).all()


@pytest.mark.parametrize(
    ("measurements", "labels", "expected"),
    [
        (f"{ROW}\n{ROW}", LABEL, "2 rows but secom_labels.data has 1"),
        (f"{ROW} 1.5", LABEL, "591 columns, expected 590"),
        (ROW.replace("1.5", "n/a", 1), LABEL, "secom.data could not be read"),
        (ROW, '0 "19/07/2008 11:55:00"', "unexpected labels"),
        (ROW, '-1 "07/19/2008 11:55:00"', "secom_labels.data could not be read"),
        (ROW, "-1", "without a timestamp"),
    ],
)
def test_malformed_source_is_rejected(
    tmp_path: Path, measurements: str, labels: str, expected: str
) -> None:
    with pytest.raises(ConvertError, match=expected):
        read_archive(make_archive(tmp_path, measurements, labels))
