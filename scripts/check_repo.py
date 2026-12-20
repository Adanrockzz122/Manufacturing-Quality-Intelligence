"""Repository hygiene checks. Standard library only, so it runs before any install.

Usage: python scripts/check_repo.py
Checks files Git tracks or would track (untracked and not ignored).
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent.parent
MAX_BYTES = 2_000_000

REQUIRED = [
    "AGENTS.md",
    "CLAUDE.md",
    "CONTRIBUTING.md",
    "README.md",
    "docs/API.md",
    "docs/HOSTING.md",
    "docs/PORTFOLIO_BRIEF.md",
    "docs/PROJECT_SPEC.md",
    "docs/ARCHITECTURE.md",
    "docs/DESIGN.md",
    "docs/IMPLEMENTATION_ROADMAP.md",
    "docs/DECISIONS.md",
    "docs/PROGRESS.md",
    "docs/DATA_DICTIONARY.md",
    "docs/TESTING.md",
    "docs/TECHNOLOGY.md",
    "docs/WORKFLOW.md",
]

FORBIDDEN_NAMES = {"kaggle.json", ".env"}
FORBIDDEN_SUFFIXES = {".csv", ".data", ".parquet", ".duckdb", ".pkl", ".joblib", ".pem", ".key"}

SECRETS = {
    "GitHub token": re.compile(r"\b(?:gh[opsu]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,})"),
    "AWS access key": re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    "API key": re.compile(r"\bsk-[A-Za-z0-9_-]{24,}"),
    "private key": re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
}

BATCH_FIELDS = [
    "Objective",
    "Functionality",
    "Implementation",
    "Files",
    "Dependencies",
    "Database",
    "API",
    "Frontend",
    "Tests",
    "Acceptance",
    "Commits",
    "Risks",
    "Done when",
]

LINK = re.compile(r"\]\((?!https?://|mailto:|#)([^)\s#]+)(?:#[^)]*)?\)")


def candidate_files() -> list[str]:
    out = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        cwd=ROOT,
        check=True,
        capture_output=True,
    ).stdout
    names = out.decode("utf-8").split("\0")
    return sorted({n for n in names if n and (ROOT / n).is_file()})


def check_files(files: list[str]) -> list[str]:
    problems = [f"missing required file: {r}" for r in REQUIRED if r not in files]
    for name in files:
        path = PurePosixPath(name)
        if path.name in FORBIDDEN_NAMES or path.suffix.lower() in FORBIDDEN_SUFFIXES:
            problems.append(f"file must not be committed: {name}")
        full = ROOT / name
        if full.stat().st_size > MAX_BYTES:
            problems.append(f"file over {MAX_BYTES} bytes: {name}")
            continue
        try:
            text = full.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        problems += [
            f"possible {kind} in {name}" for kind, rx in SECRETS.items() if rx.search(text)
        ]
        if path.suffix == ".md":
            problems += [
                f"broken link in {name}: {target}"
                for target in LINK.findall(text)
                if not (full.parent / target).exists()
            ]
    return problems


def check_roadmap(text: str) -> list[str]:
    """Each batch section must carry every planning field, in a consistent form."""
    parts = re.split(r"^## (Batch \d+)\b.*$", text, flags=re.M)
    batches = dict(zip(parts[1::2], parts[2::2], strict=True))
    problems = [] if batches else ["roadmap has no batch sections"]
    for name, body in batches.items():
        missing = [f for f in BATCH_FIELDS if f"**{f}:**" not in body]
        if missing:
            problems.append(f"roadmap {name} is missing: {', '.join(missing)}")
    return problems


def main() -> int:
    files = candidate_files()
    problems = check_files(files)
    roadmap = ROOT / "docs/IMPLEMENTATION_ROADMAP.md"
    if roadmap.exists():
        problems += check_roadmap(roadmap.read_text(encoding="utf-8"))
    for p in problems:
        print(f"FAIL {p}")
    print(f"{len(files)} files checked, {len(problems)} problem(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
