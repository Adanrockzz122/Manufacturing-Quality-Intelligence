"""The hygiene check must catch what it claims to catch."""

import subprocess
from pathlib import Path

import check_repo
import pytest


@pytest.fixture
def repo(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True)
    (tmp_path / "docs").mkdir()
    for name in check_repo.REQUIRED:
        (tmp_path / name).write_text("ok\n", encoding="utf-8")
    monkeypatch.setattr(check_repo, "ROOT", tmp_path)
    return tmp_path


def problems() -> list[str]:
    return check_repo.check_files(check_repo.candidate_files())


@pytest.mark.usefixtures("repo")
def test_clean_repository_passes() -> None:
    assert problems() == []


@pytest.mark.parametrize(
    ("name", "content", "expected"),
    [
        ("secom.data", "1 2", "must not be committed"),
        ("rows.csv", "a,b", "must not be committed"),
        (".env", "X=1", "must not be committed"),
        ("note.txt", "gh" + "p_" + "a" * 36, "possible GitHub token"),
        ("key.txt", "-----BEGIN " + "PRIVATE KEY-----", "possible private key"),
        ("page.md", "[x](missing.md)", "broken link"),
        ("big.txt", "0" * 2_000_001, "file over"),
    ],
)
def test_problem_is_caught(repo: Path, name: str, content: str, expected: str) -> None:
    (repo / name).write_text(content, encoding="utf-8")
    assert len(problems()) == 1
    assert expected in problems()[0]


def test_missing_document_is_caught(repo: Path) -> None:
    (repo / "CONTRIBUTING.md").unlink()
    assert problems() == ["missing required file: CONTRIBUTING.md"]


def test_incomplete_roadmap_batch_is_caught() -> None:
    body = "\n".join(f"- **{field}:** x" for field in check_repo.BATCH_FIELDS)
    assert check_repo.check_roadmap(f"## Batch 1: A\n{body}\n") == []
    incomplete = body.replace("**Risks:**", "**Risk:**")
    assert check_repo.check_roadmap(f"## Batch 1: A\n{incomplete}\n") == [
        "roadmap Batch 1 is missing: Risks"
    ]
