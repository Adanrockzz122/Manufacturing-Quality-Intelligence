"""Fit the published model again, without scoring the holdout.

The choice of model and its settings come from the committed holdout record, so this can
rebuild the model on any computer but cannot change it.

Usage: uv run python -m mqi.models.refit
"""

import json
import shutil
import sys
from pathlib import Path

import pandas as pd

from mqi.config import Settings
from mqi.data.columns import FAILED, SIGNALS
from mqi.data.convert import parts_path
from mqi.models.candidates import calibrated, candidates
from mqi.models.evaluate import fit_with_threshold
from mqi.models.manifest import Protocol, describe_data, describe_environment
from mqi.models.registry import save_model

PUBLISHED = Path(__file__).resolve().parents[3] / "docs" / "results" / "selection" / "holdout.json"
# Checks of the monitoring claims. They take minutes and do not depend on the model.
ROBUSTNESS = PUBLISHED.parents[1] / "robustness.json"


def main() -> int:
    settings = Settings()
    record = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    parts = pd.read_parquet(parts_path(settings.data_dir))
    end = record["data"]["development_parts"]
    if describe_data(parts, end) != record["data"]:
        print("error: the data is not the data the model was chosen on", file=sys.stderr)
        return 1

    protocol = Protocol(**record["protocol"])
    model = candidates(protocol.seed)[record["chosen"]]
    if record["calibrated"]:
        model = calibrated(model, protocol.seed)
    development = parts.iloc[:end]
    fitted, threshold = fit_with_threshold(
        model, development[SIGNALS].to_numpy(), development[FAILED].to_numpy(), seed=protocol.seed
    )
    details = {key: value for key, value in record.items() if key != "results"}
    details |= {
        "refitted_with": describe_environment(),
        "threshold": threshold,
        "inputs": SIGNALS,
    }
    save_model(fitted, details, settings.artifacts_dir / "models" / "chosen")
    runs = settings.artifacts_dir / "runs"
    runs.mkdir(parents=True, exist_ok=True)
    # The development results go with it, so that the two can always be shown together.
    names = [PUBLISHED.name, f"candidate_{record['chosen']}.json"]
    if record["calibrated"]:
        names.append("calibration.json")
    for name in names:
        shutil.copyfile(PUBLISHED.with_name(name), runs / name)
    shutil.copyfile(ROBUSTNESS, runs / ROBUSTNESS.name)
    print(f"{record['chosen']} fitted on {end} development parts. The holdout was not scored.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
