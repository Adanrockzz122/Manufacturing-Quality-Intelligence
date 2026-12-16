"""Every notebook must run from top to bottom on the real data."""

import os
import subprocess
import sys
from pathlib import Path

import pytest

from mqi.config import Settings

ROOT = Path(__file__).resolve().parent.parent


@pytest.mark.secom
@pytest.mark.parametrize(
    "notebook", sorted((ROOT / "notebooks").glob("*.ipynb")), ids=lambda p: p.stem
)
def test_notebook_runs(notebook: Path, tmp_path: Path) -> None:
    # Run in a stand-in project so that the committed charts are not overwritten.
    (tmp_path / "docs" / "images").mkdir(parents=True)
    copy = tmp_path / notebook.name
    copy.write_bytes(notebook.read_bytes())
    data_dir = (ROOT / Settings().data_dir).resolve()
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "nbconvert",
            "--to",
            "notebook",
            "--execute",
            "--inplace",
            str(copy),
        ],
        cwd=tmp_path,
        env={**os.environ, "MQI_DATA_DIR": str(data_dir)},
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr[-3000:]
    assert list((tmp_path / "docs" / "images").glob("*.png"))


def test_notebooks_are_committed_without_outputs() -> None:
    for notebook in (ROOT / "notebooks").glob("*.ipynb"):
        assert '"output_type"' not in notebook.read_text(encoding="utf-8"), notebook.name
