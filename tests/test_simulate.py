def test_exploring_finds_the_assumption_that_decides() -> None:
    from mqi.analytics.simulate import Assumptions, explore

    # Inspecting is cheap against an escaped failure, so the escaped cost decides the answer.
    given = Assumptions(
        parts=1000,
        failure_rate=0.05,
        inspected_share=0.2,
        inspection_cost=10,
        found_failure_cost=50,
        escaped_failure_cost=200,
    )
    result = explore(given, recall=0.4, recall_low=0.3, recall_high=0.6)
    assert result["simulated"] is True
    names = [s["assumption"] for s in result["swings"]]
    assert "inspected_share" not in names  # recall was measured at that share
    widths = [s["high"] - s["low"] for s in result["swings"]]
    assert widths == sorted(widths, reverse=True)
    assert len(result["cells"]) == 81
    # Cheap inspection and dear escapes: the model wins. The opposite corner: inspect nothing.
    corner = {(c["x"], c["y"]): c["winner"] for c in result["cells"]}
    assert corner[(0, 8)] == "model"
    assert corner[(8, 0)] == "none"
    # A zero stays out: the user has said it does not apply.
    assert "false_alarm_cost" not in names
