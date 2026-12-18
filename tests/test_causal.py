"""Causal readiness on diagrams whose answers are known from textbooks."""

import pytest

from mqi.plant.causal import DiagramError, readiness

CONFOUNDED = [("Batch", "Heat"), ("Batch", "Failure"), ("Heat", "Failure")]


def test_a_recorded_common_cause_is_adjusted_for() -> None:
    found = readiness(CONFOUNDED, "Heat", "Failure", recorded={"Batch"})
    assert found["assumptions"] is True
    assert found["adjust_for"] == ["Batch"]
    assert found["answerable_from_records"] is True


def test_an_unrecorded_common_cause_needs_a_trial_or_a_record() -> None:
    found = readiness(CONFOUNDED, "Heat", "Failure", recorded=set())
    assert found["answerable_from_records"] is False
    assert found["must_record"] == ["Batch"]


def test_a_collider_is_never_adjusted_for() -> None:
    # Heat and Batch both affect Inspection; adjusting for it would open a false path.
    edges = [
        ("Heat", "Failure"),
        ("Heat", "Inspection"),
        ("Batch", "Inspection"),
        ("Batch", "Failure"),
    ]
    found = readiness(edges, "Heat", "Failure", recorded={"Inspection"})
    assert found["adjust_for"] == []
    assert "Inspection" in found["do_not_adjust_for"]


def test_a_mediator_is_not_adjusted_for() -> None:
    edges = [("Heat", "Thickness"), ("Thickness", "Failure")]
    found = readiness(edges, "Heat", "Failure", recorded={"Thickness"})
    assert found["adjust_for"] == []
    assert found["do_not_adjust_for"] == ["Thickness"]


@pytest.mark.parametrize(
    ("edges", "message"),
    [
        ([("Heat", "Failure"), ("Failure", "Heat")], "circle"),
        ([("Failure", "Heat")], "no arrow path"),
        ([("A", "B")], "must both be"),
    ],
)
def test_unusable_diagrams_are_refused(edges: list[tuple[str, str]], message: str) -> None:
    with pytest.raises(DiagramError, match=message):
        readiness(edges, "Heat", "Failure", recorded=set())
