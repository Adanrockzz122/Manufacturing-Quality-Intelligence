"""Reads how far the first start has come, from a file the start-up step writes."""

import json
from pathlib import Path
from typing import Any

FILE = "progress.json"
READY = {"step": 0, "steps": 0, "title": "Ready", "done": True, "failed": False}


def read(folder: Path) -> dict[str, Any]:
    """Without a file nothing is being prepared, as in development."""
    try:
        content: dict[str, Any] = json.loads((folder / FILE).read_text(encoding="utf-8"))
    except FileNotFoundError, json.JSONDecodeError:
        return dict(READY)
    return content


def write(folder: Path, step: int, steps: int, title: str, *, failed: bool = False) -> None:
    """Replaces the file in one move, so that a reader never sees half of it."""
    folder.mkdir(parents=True, exist_ok=True)
    content = {"step": step, "steps": steps, "title": title, "done": False, "failed": failed}
    partial = folder / f"{FILE}.part"
    partial.write_text(json.dumps(content), encoding="utf-8")
    partial.replace(folder / FILE)


def finish(folder: Path) -> None:
    (folder / FILE).unlink(missing_ok=True)
