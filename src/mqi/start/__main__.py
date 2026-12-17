"""Prepare everything the product needs, once: data, model, scores, analytics and database.

Usage: python -m mqi.start [--local-copy secom.zip]

This is what the containers run first. Running it again does nothing, unless the code or the
published results have changed. The model is refitted from the published record, and the
holdout is never scored.
"""

import argparse
import hashlib
import sys
from collections.abc import Callable
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from mqi.analytics import __main__ as analytics
from mqi.api import progress
from mqi.config import Settings
from mqi.data import __main__ as data
from mqi.db import __main__ as db
from mqi.db.engine import make_engine
from mqi.db.tables import ModelRun
from mqi.explain import __main__ as explain
from mqi.models import refit

ROOT = Path(__file__).resolve().parents[3]
SOURCES = ("src/mqi/**/*.py", "migrations/**/*.py", "docs/results/**/*.json", "uv.lock")


def fingerprint(root: Path = ROOT) -> str:
    """Changes whenever the code, its libraries or the published results do."""
    digest = hashlib.sha256()
    for pattern in SOURCES:
        for path in sorted(root.glob(pattern)):
            digest.update(path.relative_to(root).as_posix().encode())
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def results_loaded(settings: Settings) -> bool:
    engine = make_engine(settings)
    try:
        with Session(engine) as session:
            return session.scalar(select(ModelRun.id).limit(1)) is not None
    except SQLAlchemyError:
        return False  # No tables yet, or an older shape of them. Both need setting up.
    finally:
        engine.dispose()


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.start")
    parser.add_argument("--local-copy", type=Path, help="use this secom.zip if it exists")
    options = parser.parse_args(arguments)
    settings = Settings()
    marker = settings.artifacts_dir / "prepared"
    current = fingerprint()
    prepared = marker.exists() and marker.read_text(encoding="utf-8") == current
    if prepared and results_loaded(settings):
        progress.finish(settings.artifacts_dir)
        print("Everything is ready. Nothing to do.")
        return 0
    marker.unlink(missing_ok=True)

    given = options.local_copy is not None and options.local_copy.exists()
    source = ["--from-file", str(options.local_copy)] if given else []
    steps: list[tuple[str, Callable[[], int]]] = [
        ("Getting SECOM", lambda: data.main(source)),
        ("Rebuilding the published model", refit.main),
        ("Scoring and explaining parts", explain.main),
        ("Building the analytics", lambda: analytics.main(["build"])),
        ("Loading the database", db.main),
    ]
    for number, (title, step) in enumerate(steps, start=1):
        print(f"[{number}/{len(steps)}] {title}", flush=True)
        progress.write(settings.artifacts_dir, number, len(steps), title)
        if step() != 0:
            progress.write(settings.artifacts_dir, number, len(steps), title, failed=True)
            if number == 1 and options.local_copy is not None:
                print(
                    "With Docker, save secom.zip in deploy/local instead, and start again. "
                    "docs/RUNBOOK.md says where to get it.",
                    file=sys.stderr,
                )
            return 1
    marker.write_text(current, encoding="utf-8")
    progress.finish(settings.artifacts_dir)
    print("Everything is ready.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
