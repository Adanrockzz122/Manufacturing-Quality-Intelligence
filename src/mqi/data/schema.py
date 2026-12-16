"""The structure every parts table must have."""

import numpy as np
import pandas as pd
import pandera.pandas as pa

from mqi.data.columns import COLUMNS, FAILED, PART_ID, SIGNALS, TESTED_AT

PARTS_SCHEMA = pa.DataFrameSchema(
    {
        PART_ID: pa.Column("int32", pa.Check.ge(1), unique=True),
        TESTED_AT: pa.Column("datetime64[us]"),
        FAILED: pa.Column(bool),
        **{
            signal: pa.Column(
                "float64",
                # Missing is allowed. Infinite is not a measurement.
                pa.Check(lambda values: ~np.isinf(values), error="infinite value"),
                nullable=True,
            )
            for signal in SIGNALS
        },
    },
    strict=True,
    ordered=True,
)


def structure_problems(parts: pd.DataFrame) -> list[str]:
    """Describe every way the table breaks the schema, one line per column and rule."""
    if list(parts.columns) != COLUMNS:
        missing = [c for c in COLUMNS if c not in parts.columns]
        extra = [c for c in parts.columns if c not in COLUMNS]
        return [f"columns differ from the contract (missing {missing}, unexpected {extra})"]
    try:
        PARTS_SCHEMA.validate(parts, lazy=True)
    except pa.errors.SchemaErrors as error:
        cases = error.failure_cases
        counts = cases.groupby(["column", "check"], sort=False, dropna=False).size()
        return [f"{column}: {check} ({count})" for (column, check), count in counts.items()]
    return []
