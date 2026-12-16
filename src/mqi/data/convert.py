"""Turn the two SECOM source files into one typed parts table."""

import io
import zipfile
from pathlib import Path

import pandas as pd

from mqi.data.columns import COLUMNS, FAILED, N_SIGNALS, PART_ID, SIGNALS, TESTED_AT

MEASUREMENTS_FILE = "secom.data"
LABELS_FILE = "secom_labels.data"
# The source contains 19/07/2008, so the day comes first.
TIMESTAMP_FORMAT = "%d/%m/%Y %H:%M:%S"
PASS, FAIL = -1, 1


class ConvertError(Exception):
    """The source files do not have the expected structure."""


def read_archive(archive: Path) -> pd.DataFrame:
    """Read the parts table from a SECOM archive."""
    with zipfile.ZipFile(archive) as files:
        measurements = _read_measurements(files.read(MEASUREMENTS_FILE))
        labels = _read_labels(files.read(LABELS_FILE))
    # The files share no identifier. Row order is the only link between them.
    if len(measurements) != len(labels):
        raise ConvertError(
            f"{MEASUREMENTS_FILE} has {len(measurements)} rows "
            f"but {LABELS_FILE} has {len(labels)}, so rows cannot be matched"
        )
    part_id = pd.Series(range(1, len(labels) + 1), name=PART_ID, dtype="int32")
    return pd.concat([part_id, labels, measurements], axis=1)[COLUMNS]


def parts_path(data_dir: Path) -> Path:
    """Where the parts table is stored."""
    return data_dir / "interim" / "parts.parquet"


def write_table(table: pd.DataFrame, path: Path) -> None:
    """Write the table so that an interrupted run never leaves a partial file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(".part")
    table.to_parquet(partial, index=False)
    partial.replace(path)


def _read_measurements(content: bytes) -> pd.DataFrame:
    try:
        # Only the literal NaN means missing, so any other text is an error.
        frame = pd.read_csv(
            io.BytesIO(content),
            sep=" ",
            header=None,
            dtype="float64",
            na_values=["NaN"],
            keep_default_na=False,
        )
    except ValueError as error:
        raise ConvertError(f"{MEASUREMENTS_FILE} could not be read: {error}") from error
    if frame.shape[1] != N_SIGNALS:
        raise ConvertError(
            f"{MEASUREMENTS_FILE} has {frame.shape[1]} columns, expected {N_SIGNALS}"
        )
    return frame.set_axis(SIGNALS, axis=1)


def _read_labels(content: bytes) -> pd.DataFrame:
    try:
        frame = pd.read_csv(io.BytesIO(content), sep=" ", header=None, names=["label", "time"])
        tested_at = pd.to_datetime(frame["time"], format=TIMESTAMP_FORMAT).astype("datetime64[us]")
    except ValueError as error:
        raise ConvertError(f"{LABELS_FILE} could not be read: {error}") from error
    if tested_at.isna().any():
        raise ConvertError(f"{LABELS_FILE} has rows without a timestamp")
    unexpected = set(frame["label"].unique()) - {PASS, FAIL}
    if unexpected:
        raise ConvertError(f"{LABELS_FILE} has unexpected labels: {sorted(unexpected, key=str)}")
    return pd.DataFrame({TESTED_AT: tested_at, FAILED: frame["label"] == FAIL})
