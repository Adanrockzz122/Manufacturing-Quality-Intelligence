"""Results that are read whole, stored as one JSON document each."""

from typing import Any

import numpy as np
import pandas as pd

from mqi.analytics.families import families, twins
from mqi.analytics.history import likeness
from mqi.data.columns import PART_ID, SIGNALS, TESTED_AT
from mqi.data.validate import LONG_GAP, validate

# Every document the interface expects. The loader refuses to continue without one of them.
DOCUMENTS = ("data_quality", "families")


def build_documents(parts: pd.DataFrame, seed: int) -> dict[str, Any]:
    documents = {
        "data_quality": data_quality(parts),
        "families": {
            "families": families(parts, seed),
            "twins": twins(parts),
            "likeness": {
                str(signal): [float(plain), float(without)]
                for signal, plain, without in likeness(parts).to_numpy()
            },
        },
    }
    assert set(documents) == set(DOCUMENTS)
    return documents


def data_quality(parts: pd.DataFrame, signals: list[str] = SIGNALS) -> dict[str, Any]:
    """The validation report, the long gaps, and how parts were spread over the days."""
    report = validate(parts)
    times = parts[TESTED_AT]
    after = np.flatnonzero((times.diff() > LONG_GAP).to_numpy())
    per_day = times.dt.strftime("%Y-%m-%d").value_counts().sort_index()
    return {
        "parts": report.n_parts,
        "signals": len(signals),
        "missing_share": float(parts[signals].isna().to_numpy().mean()),
        "ok": report.ok,
        "findings": [
            {
                "severity": finding.severity.value,
                "rule": finding.rule,
                "message": finding.message,
                "affected": list(finding.affected),
            }
            for finding in report.findings
        ],
        "gaps": [
            {
                "start": times.iloc[i - 1].isoformat(),
                "end": times.iloc[i].isoformat(),
                "hours": float((times.iloc[i] - times.iloc[i - 1]) / pd.Timedelta(hours=1)),
                "next_part": int(parts[PART_ID].iloc[i]),
            }
            for i in after
        ],
        "days": [{"day": str(day), "parts": int(n)} for day, n in per_day.items()],
    }
