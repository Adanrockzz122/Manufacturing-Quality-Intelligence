"""Score and explain parts with the chosen model, and check how stable the reasons are.

Usage: uv run python -m mqi.explain
Needs the model saved by `python -m mqi.models.selection holdout`.
"""

import json
import sys
from dataclasses import asdict

import pandas as pd

from mqi.config import Settings
from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path
from mqi.explain.contributions import explain, stability
from mqi.explain.scoring import score_parts
from mqi.models.candidates import calibrated, candidates
from mqi.models.manifest import Protocol, describe_data, describe_environment
from mqi.models.registry import RegistryError, load_model
from mqi.models.split import holdout_start, repeated_stratified

STABILITY_REPEATS = 2


def main() -> int:
    settings = Settings()
    parts = pd.read_parquet(parts_path(settings.data_dir))
    try:
        chosen, record = load_model(settings.artifacts_dir / "models" / "chosen")
    except RegistryError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    protocol = Protocol(**record["protocol"])
    end = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    if describe_data(parts, end) != record["data"]:
        print("error: the model was trained on different data", file=sys.stderr)
        return 1

    plain = candidates(protocol.seed)[record["chosen"]]
    model = calibrated(plain, protocol.seed) if record["calibrated"] else plain
    scored = score_parts(parts, protocol, model, chosen)
    folder = settings.artifacts_dir / "scores"
    folder.mkdir(parents=True, exist_ok=True)
    scored.scores.to_parquet(folder / "scores.parquet", index=False)
    scored.contributions.to_parquet(folder / "contributions.parquet", index=False)

    X, failed = parts[SIGNALS].to_numpy()[:end], parts[FAILED].to_numpy()[:end]
    repeats = repeated_stratified(failed, protocol.folds, STABILITY_REPEATS, protocol.seed)
    folds = [fold for repeat in repeats for fold in repeat]
    stable = stability(plain, X, failed, folds)
    importance = explain(chosen, X, X).importance
    summary = {
        "protocol": asdict(protocol),
        "data": record["data"],
        "environment": describe_environment(),
        "scale": explain(chosen, X, X[:1]).scale,
        "folds": len(folds),
        "signals": [
            {
                "signal": signal,
                "importance": float(importance.get(signal, 0.0)),
                "folds_in_top_10": int(row.folds_in_top),
                "median_rank": float(row.median_rank),
            }
            for signal, row in stable.head(25).iterrows()
        ],
        "ever_in_top_10": int((stable["folds_in_top"] > 0).sum()),
    }
    path = settings.artifacts_dir / "runs" / "explanations.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"{len(scored.scores)} parts scored and explained, {len(scored.contributions)} reasons")
    print(stable.head(12).to_string())
    return 0


if __name__ == "__main__":
    sys.exit(main())
