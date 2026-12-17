"""Produce every number the interface needs, or simulate an inspection policy.

Usage:
  uv run python -m mqi.analytics build
  uv run python -m mqi.analytics robustness [--jobs 6]
  uv run python -m mqi.analytics league
  uv run python -m mqi.analytics simulate --parts 1000 --failure-rate 0.06 --inspect 0.2
      --inspection-cost 1 --found-cost 10 --escaped-cost 100

Costs are yours to supply. SECOM contains none, and there are no defaults.
"""

import argparse
import json
import os
import sys
from typing import Any

import numpy as np
import pandas as pd

from mqi.analytics import faults, robustness
from mqi.analytics.decline import declined
from mqi.analytics.documents import build_documents
from mqi.analytics.families import families
from mqi.analytics.health import model_health, recall_for_share
from mqi.analytics.history import part_summary, shift_kinds, usual_before
from mqi.analytics.monitoring import replay, shifts_by_period, signal_shifts
from mqi.analytics.queue import capacity_curve
from mqi.analytics.simulate import Assumptions, simulate
from mqi.analytics.trends import period_table, signal_by_period, signal_summary, weekly_failures
from mqi.config import Settings
from mqi.data.columns import FAILED, PART_ID, TESTED_AT
from mqi.data.convert import parts_path
from mqi.data.periods import time_blocks
from mqi.models.manifest import Protocol, describe_data, describe_environment
from mqi.models.split import expanding_windows, holdout_start


def build_tables(parts: pd.DataFrame, scores: pd.DataFrame, seed: int) -> dict[str, pd.DataFrame]:
    """Every table behind the interface, by name."""
    scored = scores.merge(parts[[PART_ID, FAILED]], on=PART_ID, validate="one_to_one")
    periods = time_blocks(len(parts))
    found = replay(parts, periods)
    shifts = shifts_by_period(found, periods).rename_axis("period").reset_index()
    # The first period has nothing before it, so its shifts stay empty.
    by_period = signal_by_period(parts).merge(
        signal_shifts(found), on=["signal", "period"], how="left", validate="one_to_one"
    )
    usual = usual_before(parts)
    for extra in (shift_kinds(parts), usual):
        by_period = by_period.merge(
            extra, on=["signal", "period"], how="left", validate="one_to_one"
        )
    curves = [
        capacity_curve(group["risk"].to_numpy(), group[FAILED].to_numpy()).assign(scored_by=name)
        for name, group in scored.groupby("scored_by", sort=False)
    ]
    return {
        "weekly_failures": weekly_failures(parts),
        "periods": period_table(parts),
        "signal_summary": signal_summary(parts),
        "signal_by_period": by_period,
        "shifts": shifts.assign(worst=shifts["worst"].map(list)),
        "model_health": model_health(scored, seed),
        "capacity": pd.concat(curves, ignore_index=True),
        "part_summary": part_summary(parts, usual),
    }


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.analytics")
    stages = parser.add_subparsers(dest="stage", required=True)
    stages.add_parser("build")
    stages.add_parser("league")
    robust = stages.add_parser("robustness")
    robust.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 1) // 2))
    policy = stages.add_parser("simulate")
    policy.add_argument("--parts", type=int, required=True)
    policy.add_argument("--failure-rate", type=float, required=True)
    policy.add_argument("--inspect", type=float, required=True, help="share of parts inspected")
    policy.add_argument("--inspection-cost", type=float, required=True)
    policy.add_argument("--found-cost", type=float, required=True)
    policy.add_argument("--escaped-cost", type=float, required=True)
    options = parser.parse_args(arguments)

    settings = Settings()
    parts = pd.read_parquet(parts_path(settings.data_dir))
    if options.stage == "league":
        return _write_league(parts, settings)
    if options.stage == "robustness":
        return _write_robustness(parts, settings, options.jobs)
    path = settings.artifacts_dir / "scores" / "scores.parquet"
    if not path.exists():
        print(f"error: {path} not found. Build it with: python -m mqi.explain", file=sys.stderr)
        return 1
    scores = pd.read_parquet(path)

    if options.stage == "build":
        folder = settings.artifacts_dir / "analytics"
        folder.mkdir(parents=True, exist_ok=True)
        for name, table in build_tables(parts, scores, settings.random_seed).items():
            table.to_parquet(folder / f"{name}.parquet", index=False)
            print(f"{name}: {len(table)} rows")
        documents = build_documents(parts, settings.random_seed)
        documents["decline"] = decline_document(parts, scores, documents)
        for name, content in documents.items():
            text = json.dumps(content, allow_nan=False)
            (folder / f"{name}.json").write_text(text, encoding="utf-8")
            print(f"{name}: {len(text) // 1000} kB")
        return 0

    try:
        assumptions = Assumptions(
            parts=options.parts,
            failure_rate=options.failure_rate,
            inspected_share=options.inspect,
            inspection_cost=options.inspection_cost,
            found_failure_cost=options.found_cost,
            escaped_failure_cost=options.escaped_cost,
        )
    except ValueError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    # Only the holdout gives an honest view of what the final model finds.
    holdout = scores[scores["scored_by"] == "holdout"].merge(parts[[PART_ID, FAILED]], on=PART_ID)
    recall = recall_for_share(holdout, options.inspect, settings.random_seed)
    print(json.dumps(simulate(assumptions, recall.value, recall.low, recall.high), indent=2))
    return 0


def decline_document(
    parts: pd.DataFrame, scores: pd.DataFrame, documents: dict[str, Any]
) -> dict[str, Any]:
    """Which scored parts are unlike what their model learned from."""
    protocol = Protocol()
    end = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    [windows] = expanding_windows(
        parts[FAILED].to_numpy()[:end], protocol.windows, protocol.first_train_share
    )
    training = {f"window_{i}": len(train) for i, (train, _) in enumerate(windows, start=1)}
    stand_ins = [f["representative"] for f in documents["families"]["families"]]
    return declined(parts, scores, stand_ins, training | {"holdout": end})


def _write_league(parts: pd.DataFrame, settings: Settings) -> int:
    """Which method finds planted changes soonest. The plan is in docs/ANALYTICS.md."""
    stand_ins = [f["representative"] for f in families(parts, settings.random_seed)]
    signals = {s: parts[s].to_numpy(dtype=float) for s in stand_ins}
    usable = {s: v for s, v in signals.items() if np.isfinite(v).sum() >= 800}
    record = {
        "data": describe_data(parts, holdout_start(parts[TESTED_AT], Protocol().holdout_share)),
        "environment": describe_environment(),
        **faults.league(usable, settings.random_seed),
    }
    path = settings.artifacts_dir / "runs" / "league.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(record, indent=1) + "\n", encoding="utf-8")
    print(pd.DataFrame(record["false_alarms"]).to_string())
    return 0


def _write_robustness(parts: pd.DataFrame, settings: Settings, jobs: int) -> int:
    checks = robustness.Settings(seed=settings.random_seed)
    development = holdout_start(parts[TESTED_AT], Protocol().holdout_share)
    record = {
        "data": describe_data(parts, development),
        "environment": describe_environment(),
        **robustness.check(parts, checks, jobs),
    }
    path = settings.artifacts_dir / "runs" / "robustness.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: record[k] for k in ("links", "shifts", "values_alone")}, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
