"""Model figures quoted in the public documents must match the stored results."""

import json
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parent.parent
SELECTION = ROOT / "docs" / "results" / "selection"
README = "README.md"
CASE_STUDY = "docs/CASE_STUDY.md"
MODEL_CARD = "docs/MODEL_CARD.md"


def stored(name: str) -> dict[str, Any]:
    record: dict[str, Any] = json.loads((SELECTION / f"{name}.json").read_text(encoding="utf-8"))
    return record


def quoted(measure: dict[str, float]) -> str:
    return f"{measure['value']:.3f} ({measure['low']:.3f} to {measure['high']:.3f})"


@pytest.mark.parametrize("document", [README, CASE_STUDY, MODEL_CARD])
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
    "document", [CASE_STUDY, "docs/ANALYTICS.md", "docs/EDA_FINDINGS.md", "docs/DECISIONS.md"]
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
