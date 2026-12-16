"""The project must run on its own interpreter, never on one installed system-wide."""

import importlib
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent

LIBRARIES = [
    "alembic", "fastapi", "lightgbm", "numpy", "pandas", "pandera", "psycopg", "pyarrow",
    "pydantic", "pydantic_settings", "scipy", "shap", "sklearn", "sqlalchemy", "uvicorn",
]  # fmt: skip


def test_interpreter_belongs_to_the_project() -> None:
    assert Path(sys.prefix).resolve() == (ROOT / ".venv").resolve()


def test_interpreter_is_the_pinned_version() -> None:
    pinned = (ROOT / ".python-version").read_text(encoding="utf-8").strip()
    assert ".".join(map(str, sys.version_info[:3])) == pinned


@pytest.mark.parametrize("name", LIBRARIES)
def test_library_imports(name: str) -> None:
    importlib.import_module(name)
