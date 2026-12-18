"""Record what the API answers on synthetic data, for the interface's browser tests.

Usage: uv run python scripts/record_answers.py

The screens for computed results are tested with real answers of the right shape, not with
answers written by hand. It needs a running database, like the database tests, and uses a
temporary one. The data is synthetic, and nothing in it describes a real process.
"""

import json
import os
import secrets
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "tests")]
OUT = ROOT / "frontend" / "e2e" / "recorded.json"
PARTS = 800
EXAMPLE_POLICY = {
    "parts": 10000, "failure_rate": 0.066, "inspected_share": 0.2, "inspection_cost": 12,
    "found_failure_cost": 40, "escaped_failure_cost": 900,
}  # fmt: skip
# Made up, with parts that differ more than the people measuring them.
GAUGE = [[[p + o / 10 + r / 100 for r in range(2)] for o in range(3)] for p in range(6)]

GET = [
    "/control-chart/S060?kind=individuals&limits=resampled&first=1&last=392",
    "/control-chart/S060?kind=ewma&limits=resampled&first=1&last=392",
    "/alarm-budget?per_day=1",
    "/compare?first=600&last=800&reference=before&reference_first=1&reference_last=392",
    "/replay",
    "/ledger",
    "/power?auc=0.6&failure_rate=0.066&likeness=1",
    "/lesson?seed=0",
    "/league",
    "/fault/S060?fault=step&size=1&at=400&seed=0",
    "/whole-process",
    "/reproductions",
    "/pairs/700?second=701",
    "/pairs/700",
    "/parts/700/neighbours?days=2&show_results=false",
    "/reduction",
    "/methods",
    "/adaptation",
    "/landscape?start=0&bins=40",
    "/dossier/model",
    "/forecasts",
    "/ranges?signals=S060,S001,S206",
]
POST: dict[str, Any] = {
    "/alerts": {"watch": "readings", "distance": 2, "hold": 2, "families": 5},
}


def shorten(value: Any, keep: int = 150) -> Any:
    """Long lists of points make the file large without testing anything more."""
    if isinstance(value, dict):
        return {k: shorten(v, keep) for k, v in value.items()}
    if isinstance(value, float):
        return float(f"{value:.4g}")
    if isinstance(value, list):
        step = max(1, len(value) // keep) if len(value) not in (590, 576) else 1
        return [shorten(v, keep) for v in value[::step]]
    return value


def main() -> int:
    import conftest
    from fastapi.testclient import TestClient
    from sqlalchemy import text

    from mqi.api.app import create_app
    from mqi.config import Settings
    from mqi.db.__main__ import migrate
    from mqi.db.engine import make_engine
    from mqi.db.load import load, read_inputs

    folder = conftest.synthetic_run(Path(tempfile.mkdtemp(prefix="mqi-record-")), PARTS)
    server = Settings(_env_file=ROOT / ".env")  # type: ignore[call-arg]
    settings = server.model_copy(
        update={
            "data_dir": folder / "data",
            "artifacts_dir": folder / "artifacts",
            "db_name": f"mqi_record_{secrets.token_hex(4)}",
        }
    )
    admin = make_engine(server, "postgres").execution_options(isolation_level="AUTOCOMMIT")
    with admin.connect() as connection:
        connection.execute(text(f'CREATE DATABASE "{settings.db_name}"'))
    answers: dict[str, Any] = {}
    try:
        engine = make_engine(settings)
        migrate(engine)
        load(engine, read_inputs(settings))
        engine.dispose()
        with TestClient(create_app(settings), base_url="http://localhost") as client:
            for path in GET:
                answer = client.get(f"/api{path}")
                answer.raise_for_status()
                answers[path] = answer.json()
            answers["/replay"] = answers["/replay"][:4]
            for moment in answers["/replay"]:
                path = f"/replay/{moment['parts']}?delay=2"
                answers[path] = client.get(f"/api{path}").json()
            for path, body in POST.items():
                answer = client.post(f"/api{path}", json=body)
                answer.raise_for_status()
                answers[path] = answer.json()
            for path, body in {
                "/experiments/plan": {
                    "factors": [{"name": "Heat", "low": 180, "high": 220},
                                {"name": "Time", "low": 30, "high": 45}],
                    "design": "full", "repeats": 2, "centres": 1, "blocks": 2, "effect": 1,
                },
                "/gauge-study": {"readings": GAUGE},
                "/simulate/explore": EXAMPLE_POLICY,
                "/ask": {"question": "What changed in early September?"},
                "/causal-readiness": {
                    "edges": [{"source": "Batch", "target": "Heat"},
                              {"source": "Batch", "target": "Failure"},
                              {"source": "Heat", "target": "Failure"}],
                    "cause": "Heat", "effect": "Failure", "recorded": [],
                },
                "/loop/step": {"names": ["Temperature", "Pressure", "Time"], "runs": [],
                               "precision": 0.75},
                "/score": {"signals": {"S060": 1.0, "S001": 3000.0}},
                "/capability": {"values": [10 + (i % 7) / 10 for i in range(120)],
                                "lower": 8, "upper": 12},
            }.items():  # fmt: skip
                answer = client.post(f"/api{path}", json=body)
                answer.raise_for_status()
                answers[path] = answer.json()
            # Two answers from one address, so these are kept by what was asked.
            for claim in ("differs", "shifted"):
                body = {"signal": "S001", "claim": claim, "period": 3}
                answers[f"/challenge#{claim}"] = client.post("/api/challenge", json=body).json()
    finally:
        with admin.connect() as connection:
            connection.execute(text(f'DROP DATABASE "{settings.db_name}" WITH (FORCE)'))
        admin.dispose()
    OUT.write_text(json.dumps(shorten(answers), separators=(",", ":")) + os.linesep.strip("\r"))
    print(f"{len(answers)} answers, {OUT.stat().st_size // 1000} kB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
