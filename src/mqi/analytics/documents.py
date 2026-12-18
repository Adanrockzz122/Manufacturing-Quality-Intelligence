"""Results that are read whole, stored as one JSON document each."""

from typing import Any

import numpy as np
import pandas as pd

from mqi.analytics.events import REACH, Dated, dated_changes, group_events, operating_states
from mqi.analytics.failures import failure_monitor
from mqi.analytics.families import families, twins
from mqi.analytics.history import likeness
from mqi.analytics.multivariate import monitor
from mqi.analytics.onsets import MAX_P, changes_in_readings, describe, measuring_plans
from mqi.analytics.reduction import reduction
from mqi.analytics.replay import replay_timeline
from mqi.analytics.signals import varying_signals
from mqi.data.columns import PART_ID, SIGNALS, TESTED_AT
from mqi.data.validate import LONG_GAP, validate

# Every document the interface expects. The loader refuses to continue without one of them.
DOCUMENTS = (
    "data_quality",
    "families",
    "onsets",
    "events",
    "states",
    "failure_monitor",
    "replay",
    "multivariate",
    "reduction",
    "decline",
)


def build_documents(parts: pd.DataFrame, seed: int) -> dict[str, Any]:
    found = changes_and_families(parts, seed)
    stand_ins = [f["representative"] for f in found["families"]["families"]]
    documents = {
        **found,
        "data_quality": data_quality(parts),
        "failure_monitor": failure_monitor(parts, seed),
        "multivariate": monitor(parts, stand_ins, seed),
        "replay": {"checkpoints": replay_timeline(parts, seed)},
        "reduction": reduction(parts, found["onsets"]["signals"]),
    }
    assert set(documents) | {"decline"} == set(DOCUMENTS)
    return documents


def changes_and_families(parts: pd.DataFrame, seed: int) -> dict[str, Any]:
    """Which signals belong together, when each changed, and which changes came together."""
    grouped = families(parts, seed)
    readings = changes_in_readings(parts, seed)
    plans = measuring_plans(parts, seed)
    return {
        "onsets": {
            "max_p": MAX_P,
            "compared": len(varying_signals(parts)),
            "signals": {
                signal: [describe(change, parts) for change in changes]
                for signal, changes in readings.items()
            },
            "plans": [
                {
                    "signals": list(plan.signals),
                    "missing": plan.missing,
                    "changes": [describe(change, parts) for change in plan.changes],
                }
                for plan in plans
            ],
        },
        "events": events(parts, dated_changes(readings, plans, grouped), seed),
        "states": operating_states(parts, grouped, seed),
        "families": {
            "families": grouped,
            "twins": twins(parts),
            "likeness": {
                str(signal): [float(plain), float(without)]
                for signal, plain, without in likeness(parts).to_numpy()
            },
        },
    }


def events(parts: pd.DataFrame, changes: list[Dated], seed: int) -> dict[str, Any]:
    """Events with part numbers and times. Numbered in time order."""
    part, times = parts[PART_ID].to_numpy(), parts[TESTED_AT]
    return {
        "changes": len(changes),
        "reach": REACH,
        "events": [
            {
                "event": number,
                "part": int(part[event["position"]]),
                "part_first": int(part[event["first"]]),
                "part_last": int(part[event["last"]]),
                "date": times.iloc[event["position"]].isoformat(),
                "date_first": times.iloc[event["first"]].isoformat(),
                "date_last": times.iloc[event["last"]].isoformat(),
                **{key: event[key] for key in ("families", "limit", "readings", "measuring")},
            }
            for number, event in enumerate(group_events(changes, seed), start=1)
        ],
        # Every dated change, so that the picture shows more than what was grouped.
        "dates": [
            {"part": int(part[d.position]), "kind": d.kind, "signals": len(d.signals)}
            for d in changes
        ],
    }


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
