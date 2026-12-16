"""The module boundaries in pyproject.toml must catch a violation, not just exist."""

import os
import shutil
import subprocess
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUN_LINTER = "from importlinter.cli import lint_imports_command; lint_imports_command()"


def lint(project: Path) -> subprocess.CompletedProcess[str]:
    """Run the real contract against a stand-in package in an empty project."""
    shutil.copy(ROOT / "pyproject.toml", project)
    code = f"import sys; sys.path.insert(0, {str(project)!r}); {RUN_LINTER}"
    return subprocess.run(
        [sys.executable, "-c", code, "--no-cache"],
        cwd=project,
        capture_output=True,
        text=True,
        encoding="utf-8",
        env={**os.environ, "PYTHONUTF8": "1"},
        check=False,
    )


def make_package(project: Path, data_source: str) -> None:
    """Create an empty module for every layer in the contract, with an import in `data`."""
    settings = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    contract = settings["tool"]["importlinter"]["contracts"][0]
    for layer in contract["layers"]:
        module = layer.strip("()")
        folder = project / "mqi" / module
        folder.mkdir(parents=True)
        source = data_source if module == "data" else ""
        (folder / "__init__.py").write_text(source, encoding="utf-8")
    (project / "mqi" / "__init__.py").touch()


def test_allowed_import_passes(tmp_path: Path) -> None:
    make_package(tmp_path, "import mqi.config\n")
    result = lint(tmp_path)
    assert result.returncode == 0, result.stdout + result.stderr


def test_upward_import_is_caught(tmp_path: Path) -> None:
    make_package(tmp_path, "import mqi.api\n")
    result = lint(tmp_path)
    assert result.returncode == 1, result.stdout + result.stderr
    assert "mqi.data is not allowed to import mqi.api" in result.stdout
