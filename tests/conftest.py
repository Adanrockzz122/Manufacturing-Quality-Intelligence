"""Shared fixtures: a complete synthetic run, and a temporary database to load it into."""

import json
import secrets
from collections.abc import Iterator
from dataclasses import asdict
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from mqi.analytics import __main__ as analytics
from mqi.api.app import create_app
from mqi.config import Settings
from mqi.data.columns import FAILED, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path, write_table
from mqi.data.synthetic import synthetic_parts
from mqi.db.__main__ import migrate
from mqi.db.engine import make_engine
from mqi.db.load import Inputs, load, read_inputs
from mqi.explain import __main__ as explain
from mqi.models.candidates import candidates
from mqi.models.manifest import Protocol, describe_data, describe_environment
from mqi.models.registry import save_model
from mqi.models.selection import score_holdout
from mqi.models.split import holdout_start

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="session")
def finished_run(tmp_path_factory: pytest.TempPathFactory) -> Path:
    return synthetic_run(tmp_path_factory.mktemp("run"), 400)


def synthetic_run(folder: Path, n_parts: int) -> Path:
    """Every file the loader needs, made from synthetic parts with a quick model."""
    parts = synthetic_parts(n_parts, seed=2)
    protocol = Protocol(folds=3, repeats=1, resamples=10, permutations=1, seed=0)
    end = holdout_start(parts[TESTED_AT], protocol.holdout_share)
    record = {
        "protocol": asdict(protocol),
        "data": describe_data(parts, end),
        "environment": describe_environment(),
        "chosen": "logistic_regression",
        "calibrated": False,
    }
    model = candidates(0)["logistic_regression"]
    model.fit(parts[SIGNALS].to_numpy()[:end], parts[FAILED].to_numpy()[:end])
    results, _, threshold = score_holdout("chosen", model, parts, protocol)

    write_table(parts, parts_path(folder / "data"))
    details = record | {"inputs": SIGNALS, "threshold": threshold}
    save_model(model, details, folder / "artifacts" / "models" / "chosen")
    runs = folder / "artifacts" / "runs"
    runs.mkdir()
    holdout = record | {"results": {"chosen": results}}
    (runs / "holdout.json").write_text(json.dumps(holdout), encoding="utf-8")
    development = {"stratified": results, "later_production": results, "permutation_p": 0.5}
    (runs / "candidate_logistic_regression.json").write_text(
        json.dumps(record | development), encoding="utf-8"
    )
    # Invented figures: the real checks take minutes, and are tested on their own.
    links = {
        "signals": 8, "parts": 120, "failures": 12, "p": 0.4,
        "average_effect": 0.51, "average_effect_low": 0.45, "average_effect_high": 0.57,
    }  # fmt: skip
    shifts = [
        {"period": p, "run": run, "expected": 20.0, "expected_low": 5.0, "expected_high": 90.0}
        for run in (14, 28, 49)
        for p in range(1, 8)
    ]
    checks = {"data": record["data"], "links": links, "shifts": shifts}
    (runs / "robustness.json").write_text(json.dumps(checks), encoding="utf-8")
    with pytest.MonkeyPatch.context() as patch:
        patch.chdir(folder)
        patch.setenv("MQI_DATA_DIR", str(folder / "data"))
        patch.setenv("MQI_ARTIFACTS_DIR", str(folder / "artifacts"))
        assert explain.main() == 0
        assert analytics.main(["build"]) == 0
    return folder


@pytest.fixture(scope="session")
def run_settings(finished_run: Path) -> Settings:
    """Settings that point to the synthetic run, with the real server's connection details."""
    server = Settings(_env_file=ROOT / ".env")  # type: ignore[call-arg]
    return server.model_copy(
        update={
            "data_dir": finished_run / "data",
            "artifacts_dir": finished_run / "artifacts",
            "db_name": f"mqi_test_{secrets.token_hex(6)}",
        }
    )


@pytest.fixture(scope="session")
def database(run_settings: Settings) -> Iterator[Engine]:
    """An empty database of its own, removed afterwards. The real one is never touched."""
    server = make_engine(run_settings, "postgres").execution_options(isolation_level="AUTOCOMMIT")
    with server.connect() as connection:
        connection.execute(text(f'CREATE DATABASE "{run_settings.db_name}"'))
    engine = make_engine(run_settings)
    yield engine
    engine.dispose()
    with server.connect() as connection:
        connection.execute(text(f'DROP DATABASE "{run_settings.db_name}" WITH (FORCE)'))
    server.dispose()


@pytest.fixture(scope="module")
def inputs(run_settings: Settings) -> Inputs:
    return read_inputs(run_settings)


@pytest.fixture(scope="module")
def client(database: Engine, run_settings: Settings, inputs: Inputs) -> Iterator[TestClient]:
    migrate(database)
    load(database, inputs)
    with TestClient(create_app(run_settings), base_url="http://localhost") as test_client:
        yield test_client
