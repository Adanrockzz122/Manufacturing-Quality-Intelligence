"""Every claim the project has made, with its test and whether it held.

Built from the stored records each time results are loaded, so that no figure here can differ
from its source. A claim that failed stays in the list. Adding a claim to the product means
adding it here.
"""

import json
from pathlib import Path
from typing import Any

PUBLISHED = Path(__file__).resolve().parents[3] / "docs" / "results"


def _record(name: str) -> dict[str, Any]:
    content: dict[str, Any] = json.loads((PUBLISHED / f"{name}.json").read_text(encoding="utf-8"))
    return content


def published(name: str) -> dict[str, Any]:
    """A study kept in docs/results. Its data and environment stay in the file."""
    return {k: v for k, v in _record(name).items() if k not in ("data", "environment")}


def published_league() -> dict[str, Any]:
    """The comparison of methods."""
    return published("league")


def _interval(measure: dict[str, float]) -> str:
    return f"{measure['value']:.3f} ({measure['low']:.3f} to {measure['high']:.3f})"


def published_claims() -> list[dict[str, Any]]:
    """Claims about SECOM that rest on the records kept in the repository."""
    robust, holdout = _record("robustness"), _record("selection/holdout")
    chosen, calibration = _record("selection/candidate_lightgbm"), _record("selection/calibration")
    logistic, league = _record("baselines/logistic_regression"), _record("league")
    links = robust["links"]
    effect = {
        "value": links["average_effect"],
        "low": links["average_effect_low"],
        "high": links["average_effect_high"],
    }
    shifts = [r for r in robust["shifts"] if r["run"] == 28]
    over, usual = ([r[k] for r in shifts] for k in ("over_threshold", "expected"))
    final = holdout["results"]["chosen"]["roc_auc"]
    held_back = holdout["data"]["parts"] - holdout["data"]["development_parts"]
    return [
        {
            "id": "links-last",
            "claim": "Signals that read differently in failed parts keep doing so",
            "test": f"The eight signals found in the earliest parts, in the {links['parts']} parts "
            "made after them. Results shuffled within periods 10,000 times",
            "result": f"Average AUC {_interval(effect)}, where 0.5 is no difference. "
            f"p = {links['p']:.2f}",
            "status": "held" if links["p"] < 0.05 else "failed",
            "planned": "dce414e",
            "record": "docs/results/robustness.json",
            "consequence": "The product had said the opposite. Every screen now says that such "
            "differences did not last (D-015)",
            "screen": "/signals",
        },
        {
            "id": "periods-differ",
            "claim": "Each period really differs from everything before it",
            "test": "Scattered runs of 28 parts in place of the period, 400 times, and again with "
            "runs of 14 and 49",
            "result": f"{min(over)} to {max(over)} signals over the limit, where "
            f"{min(usual):.0f} to {max(usual):.0f} would be expected",
            "status": "held"
            if all(r["over_threshold"] > r["expected_high"] for r in robust["shifts"])
            else "failed",
            "planned": "dce414e",
            "record": "docs/results/robustness.json",
            "consequence": "Monitoring leads the product (D-013)",
            "screen": "/overview",
        },
        {
            "id": "development-skill",
            "claim": "The chosen model ranks failures better than chance and the calendar",
            "test": "Repeated validation on shuffled development parts, and the whole procedure "
            "rerun after shuffling signals within periods 200 times",
            "result": "ROC-AUC within periods "
            f"{_interval(chosen['stratified']['roc_auc_within_periods'])}, shuffle test "
            f"p = {chosen['permutation_p']:.3f}. Both before calibration",
            "status": "held",
            "planned": "c8a2393",
            "record": "docs/results/selection/candidate_lightgbm.json",
            "consequence": "The model went on to the final test",
            "screen": "/model",
        },
        {
            "id": "later-skill",
            "claim": "The chosen model ranks failures on later production",
            "test": f"The latest {held_back} parts, set aside at the start and scored once",
            "result": f"ROC-AUC {_interval(final)}, where 0.5 is chance",
            "status": "held" if final["low"] > 0.5 else "unclear",
            "planned": "c8a2393",
            "record": "docs/results/selection/holdout.json",
            "consequence": "Risk scores are an experiment and always carry this result. No new "
            "model can be confirmed on SECOM",
            "screen": "/queue",
        },
        {
            "id": "calibrated-later",
            "claim": "Calibrated scores can be read as chances on later production",
            "test": "Predicted against actual failure rates in two later windows",
            "result": f"{calibration['mean_predicted_risk_later']:.1%} predicted, "
            f"{calibration['actual_failure_rate_later']:.1%} failed",
            "status": "failed",
            "planned": None,
            "record": "docs/results/selection/calibration.json",
            "consequence": "The model page says that scores carry the past rate forward",
            "screen": "/model",
        },
        {
            "id": "simple-model",
            "claim": "A simple model with a good-looking score has found something",
            "test": "The shuffle test, with signals shuffled within periods",
            "result": f"ROC-AUC {_interval(logistic['stratified']['roc_auc'])} looks good, but "
            f"p = {logistic['permutation_p']:.2f}: not shown to be more than the calendar",
            "status": "failed",
            "planned": None,
            "record": "docs/results/baselines/logistic_regression.json",
            "consequence": "Every model must beat one that knows only the date",
            "screen": "/model",
        },
        {
            "id": "better-method",
            "claim": "Another method finds changes sooner than the one in use",
            "test": f"Faults planted in {league['signals']} real signals, with six methods at the "
            "same false alarm rate",
            "result": "None was better in most of the cases that count",
            "status": "failed",
            "planned": None,
            "record": "docs/results/league.json",
            "consequence": "The stability index stays. The plan was written before the run, but "
            "committed after the results were read",
            "screen": "/lab",
        },
    ]


def descriptive_claims(documents: dict[str, Any]) -> list[dict[str, Any]]:
    """What the record shows when all of it is looked at. Nobody predicted these."""
    events = documents["events"]["events"]
    states, whole = documents["states"]["states"], documents["multivariate"]
    alarms = whole["false_alarms"]
    common = {"status": "explored", "planned": None, "record": None}
    return [
        {
            **common,
            "id": "events",
            "claim": "On some dates, more signals changed than chance would gather",
            "test": "The same changes scattered over the timeline 2,000 times",
            "result": " ".join(
                f"{e['families']} families around part {e['part']}, where {e['limit']} are needed."
                for e in events
            )
            or "No date stands out.",
            "consequence": "Shown as dates to look into, with no reason given",
            "screen": "/changes",
        },
        {
            **common,
            "id": "states",
            "claim": "Production moves between lasting states",
            "test": "States chosen by half of the signal families, and again by the other half",
            "result": f"{states} states were found again"
            if states
            else "No grouping was found again",
            "consequence": "Shown without names, because nobody can say what a state is",
            "screen": "/changes",
        },
        {
            **common,
            "id": "whole-process",
            "claim": "All signals can be watched at once without crying wolf",
            "test": "Limits set on parts left out while learning, then checked on other parts",
            "result": f"{alarms['honest']:.1%} false alarms, where {whole['rate']:.0%} is the aim. "
            f"The textbook way gave {alarms['textbook']:.0%}",
            "consequence": "The whole-process chart uses these limits",
            "screen": "/whole",
        },
    ]


def ledger(documents: dict[str, Any]) -> dict[str, Any]:
    return {"claims": published_claims() + descriptive_claims(documents)}
