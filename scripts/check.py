"""Run every check that needs no real data or database. CI runs those two separately.

Usage: uv run python scripts/check.py
"""

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

CHECKS = {
    "repository": ["python", "scripts/check_repo.py"],
    "lint": ["ruff", "check", "."],
    "format": ["ruff", "format", "--check", "."],
    "types": ["mypy"],
    "boundaries": ["lint-imports"],
    "tests": ["pytest", "-q", "--cov=mqi", "--cov-report=term-missing:skip-covered"],
    # The target in docs/TESTING.md, for the code that produces findings.
    "coverage": [
        "coverage",
        "report",
        "--include=src/mqi/features/*,src/mqi/models/*,src/mqi/analytics/*",
        "--fail-under=85",
        "--format=total",
    ],
}


def main() -> int:
    failed = []
    for name, command in CHECKS.items():
        print(f"\n== {name}", flush=True)
        run = ["uv", "run", "--locked", *command]
        env = {**os.environ, "PYTHONUTF8": "1"}
        if subprocess.run(run, cwd=ROOT, env=env, check=False).returncode != 0:
            failed.append(name)
    print(f"\n{'FAILED: ' + ', '.join(failed) if failed else 'All checks passed'}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
