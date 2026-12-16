import numpy as np
import pandas as pd
import pytest

from mqi.data.columns import FAILED, TESTED_AT
from mqi.data.synthetic import synthetic_parts
from mqi.models.split import expanding_windows, holdout_start, repeated_stratified


def test_every_development_part_is_tested_before_every_holdout_part() -> None:
    for seed in range(20):
        times = synthetic_parts(100, seed=seed)[TESTED_AT]
        start = holdout_start(times, 0.2)
        assert times.iloc[:start].max() < times.iloc[start:].min()
        assert len(times) - start >= 20


def test_parts_tested_together_stay_together() -> None:
    times = pd.Series(pd.to_datetime([f"2000-01-0{day}" for day in (1, 2, 3, 3, 3, 4)]))
    assert holdout_start(times, 0.5) == 2


def test_impossible_holdouts_are_rejected() -> None:
    same = pd.Series([pd.Timestamp("2000-01-01")] * 5)
    with pytest.raises(ValueError, match="every part"):
        holdout_start(same, 0.5)
    with pytest.raises(ValueError, match="between 0 and 1"):
        holdout_start(same, 1.0)
    with pytest.raises(ValueError, match="time order"):
        holdout_start(pd.Series(pd.to_datetime(["2000-01-02", "2000-01-01"])), 0.5)


def test_repeated_stratified_tests_each_part_once_per_repeat() -> None:
    failed = synthetic_parts(200)[FAILED].to_numpy()
    repeats = repeated_stratified(failed, folds=5, repeats=3, seed=1)
    assert len(repeats) == 3
    for repeat in repeats:
        tested = np.concatenate([test for _, test in repeat])
        assert sorted(tested) == list(range(200))
        for train, test in repeat:
            assert not set(train) & set(test)
            assert failed[test].sum() == 4
    assert not np.array_equal(repeats[0][0][1], repeats[1][0][1])


def test_same_seed_gives_the_same_splits() -> None:
    failed = synthetic_parts(100)[FAILED].to_numpy()
    first, second = (repeated_stratified(failed, 5, 2, seed=7) for _ in range(2))
    np.testing.assert_equal(first, second)


def test_windows_only_look_forward() -> None:
    failed = np.tile([True, False], 50)
    [folds] = expanding_windows(failed, windows=5, first_train_share=0.5)
    assert len(folds) == 5
    for train, test in folds:
        assert train.max() + 1 == test.min()
    assert np.array_equal(np.concatenate([test for _, test in folds]), np.arange(50, 100))


def test_window_without_failures_is_rejected() -> None:
    failed = np.zeros(100, dtype=bool)
    failed[:60] = True
    with pytest.raises(ValueError, match="use fewer windows"):
        expanding_windows(failed, windows=5, first_train_share=0.5)
