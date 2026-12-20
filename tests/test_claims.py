"""Model figures quoted in the public documents must match the stored results."""

import json
import re
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parent.parent
SELECTION = ROOT / "docs" / "results" / "selection"
README = "README.md"
CASE_STUDY = "docs/CASE_STUDY.md"
MODEL_CARD = "docs/MODEL_CARD.md"
BRIEF = "docs/PORTFOLIO_BRIEF.md"


def stored(name: str) -> dict[str, Any]:
    record: dict[str, Any] = json.loads((SELECTION / f"{name}.json").read_text(encoding="utf-8"))
    return record


def quoted(measure: dict[str, float]) -> str:
    return f"{measure['value']:.3f} ({measure['low']:.3f} to {measure['high']:.3f})"


@pytest.mark.parametrize("document", [README, CASE_STUDY, MODEL_CARD, BRIEF])
def test_documents_say_which_holdout_result_the_model_had(document: str) -> None:
    text = (ROOT / document).read_text(encoding="utf-8")
    chosen = stored("holdout")["results"]["chosen"]
    measure = "roc_auc_within_periods" if document == CASE_STUDY else "roc_auc"
    assert quoted(chosen[measure]) in text


def test_case_study_compares_the_same_measure_throughout() -> None:
    text = (ROOT / CASE_STUDY).read_text(encoding="utf-8")
    # The holdout was scored by the calibrated model, so development must describe it too.
    development = stored("calibration")
    for stage in ("stratified", "later_production"):
        assert quoted(development[stage]["roc_auc_within_periods"]) in text


def test_case_study_counts_what_the_model_found() -> None:
    record = stored("holdout")
    data = record["data"]
    failures = 104 - data["development_failures"]
    found = round(record["results"]["chosen"]["recall_at_20%"]["value"] * failures)
    text = (ROOT / CASE_STUDY).read_text(encoding="utf-8")
    assert f"{found} of the {failures} failures" in text
    assert f"latest {data['parts'] - data['development_parts']} parts" in text


@pytest.mark.parametrize("document", [README, CASE_STUDY])
def test_public_documents_state_independence_and_credit_the_data(document: str) -> None:
    text = (ROOT / document).read_text(encoding="utf-8")
    for needed in (
        "10.24432/C54305",
        "creativecommons.org/licenses/by/4.0",
        "not aerospace data",
        "Rangsons Aerospace",
        "endorsed",
    ):
        assert needed in text, needed


@pytest.mark.parametrize(
    "document",
    [CASE_STUDY, BRIEF, "docs/ANALYTICS.md", "docs/EDA_FINDINGS.md", "docs/DECISIONS.md"],
)
def test_documents_say_that_the_links_did_not_last(document: str) -> None:
    record = json.loads((ROOT / "docs/results/robustness.json").read_text(encoding="utf-8"))
    links = record["links"]
    measure = {
        "value": links["average_effect"],
        "low": links["average_effect_low"],
        "high": links["average_effect_high"],
    }
    assert links["p"] > 0.05
    assert quoted(measure) in (ROOT / document).read_text(encoding="utf-8")


def test_every_proposed_feature_has_a_status() -> None:
    proposal = (ROOT / "docs/FEATURE_DISCOVERY_AND_PRODUCT_EVOLUTION.md").read_text("utf-8")
    proposed = re.findall(r"^### ([SMLX]\d\d) (.+)$", proposal, re.M)
    assert len(proposed) == 75
    status = (ROOT / "docs/FEATURE_STATUS.md").read_text("utf-8")
    rows = re.findall(r"^\| ([SMLX]\d\d) \| (.+?) \| (.+?) \| (.*?) ?\|$", status, re.M)
    assert [(i, name) for i, name, _, _ in rows] == proposed
    for feature, _, state, where in rows:
        assert state in {"Built", "Demonstration", "Foundation", "Planned"}, feature
        assert where or state == "Planned", feature


def test_documents_count_the_features_as_the_status_list_does() -> None:
    status = (ROOT / "docs/FEATURE_STATUS.md").read_text("utf-8")
    states = re.findall(r"^\| [SMLX]\d\d \| .+? \| (.+?) \|", status, re.M)
    words = {4: "four", 6: "six"}
    built, shown, begun = (states.count(s) for s in ("Built", "Demonstration", "Foundation"))
    text = (ROOT / CASE_STUDY).read_text("utf-8")
    assert f"Of the {len(states)} features" in text
    assert f"{built} are built, {words[shown]} work only on synthetic or user data" in text
    assert f"{words[begun]} are foundations" in text


@pytest.mark.parametrize("document", [README, CASE_STUDY])
def test_every_picture_is_there_and_says_what_it_shows(document: str) -> None:
    path = ROOT / document
    # The badges of the workflows are drawn by GitHub.
    pictures = re.findall(r"!\[(.*?)\]\((?!https://)(.+?)\)", path.read_text("utf-8"))
    assert pictures
    for words, target in pictures:
        assert words, target
        assert (path.parent / target).is_file(), target


def test_the_brief_and_the_readme_count_what_is_there() -> None:
    screens = (ROOT / "frontend/src/app/screens.ts").read_text("utf-8")
    described = json.loads((ROOT / "docs/openapi.json").read_text("utf-8"))["paths"]
    status = (ROOT / "docs/FEATURE_STATUS.md").read_text("utf-8")
    states = re.findall(r"^\| [SMLX]\d\d \| .+? \| (.+?) \|", status, re.M)
    built, shown, begun = (states.count(s) for s in ("Built", "Demonstration", "Foundation"))
    for document in (README, BRIEF):
        text = (ROOT / document).read_text("utf-8")
        assert f"{len(re.findall(r'{ path: ', screens))} " in text, document
        assert f"{sum(map(len, described.values()))} endpoints" in text, document
        assert f"{built} built, {shown} " in text, document
        assert f"{begun} foundations" in text, document


def test_the_brief_quotes_the_stored_checks() -> None:
    text = (ROOT / BRIEF).read_text("utf-8")
    calibrated = stored("calibration")["stratified"]["roc_auc_within_periods"]
    assert quoted(calibrated) in text
    record = json.loads((ROOT / "docs/results/robustness.json").read_text("utf-8"))
    expected = [row["expected"] for row in record["shifts"] if row["run"] == 28]
    assert f"about {min(expected):.0f} to {max(expected):.0f} would be expected" in text


def test_every_commit_in_a_result_can_be_found() -> None:
    results = ROOT / "docs/results"
    table = (results / "COMMIT_IDS.md").read_text("utf-8")
    for path in results.rglob("*.json"):
        for commit in re.findall(r'"commit": "([0-9a-f]{40})"', path.read_text("utf-8")):
            row = next(line for line in table.splitlines() if f"`{commit[:12]}`" in line)
            assert path.relative_to(results).as_posix() in row, path.name
