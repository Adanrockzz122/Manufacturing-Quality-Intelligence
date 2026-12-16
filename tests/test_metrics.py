import numpy as np
import pytest
from sklearn import metrics as sk

from mqi.models.metrics import (
    Estimate,
    balanced_error,
    brier,
    compare_folds,
    estimate_all,
    mcc,
    pr_auc,
    recall_at,
    roc_auc,
    roc_auc_within,
)

ONE = np.zeros(300, dtype=int)  # a single period


def example(seed: int, decimals: int) -> tuple[np.ndarray, np.ndarray]:
    """Rare failures and weakly related scores. Few decimals give many ties."""
    rng = np.random.default_rng(seed)
    failed = rng.random(300) < 0.1
    return failed, np.clip(rng.normal(0.3 + 0.1 * failed, 0.15), 0, 1).round(decimals)


@pytest.mark.parametrize("seed", range(5))
@pytest.mark.parametrize("decimals", [1, 8])
def test_measures_match_scikit_learn(seed: int, decimals: int) -> None:
    failed, score = example(seed, decimals)
    flagged = score > 0.35
    assert roc_auc(failed, score) == pytest.approx(sk.roc_auc_score(failed, score))
    assert pr_auc(failed, score) == pytest.approx(sk.average_precision_score(failed, score))
    assert brier(failed, score) == pytest.approx(sk.brier_score_loss(failed, score))
    assert mcc(failed, flagged) == pytest.approx(sk.matthews_corrcoef(failed, flagged))
    expected = 1 - sk.balanced_accuracy_score(failed, flagged)
    assert balanced_error(failed, flagged) == pytest.approx(expected)


def test_auc_within_periods_ignores_time() -> None:
    """Failures are common in the first period, and the score is the period itself."""
    periods = np.repeat([0, 1], 100)
    failed = np.concatenate([np.arange(100) < 30, np.arange(100) < 5])
    by_time = 1.0 - periods
    assert roc_auc(failed, by_time) > 0.7
    assert roc_auc_within(failed, by_time, periods) == 0.5
    assert roc_auc_within(failed, failed.astype(float), periods) == 1
    assert roc_auc_within(failed, by_time, np.arange(200)) == 0.5


def test_auc_within_one_period_is_the_ordinary_auc() -> None:
    failed, score = example(0, 8)
    assert roc_auc_within(failed, score, ONE) == pytest.approx(roc_auc(failed, score))


def test_recall_at_budget() -> None:
    failed = np.array([True, False, True, False, False, False, False, False, False, True])
    score = np.arange(10, 0, -1) / 10
    assert recall_at(0.1)(failed, score) == pytest.approx(1 / 3)
    assert recall_at(0.3)(failed, score) == pytest.approx(2 / 3)
    assert recall_at(1.0)(failed, score) == 1


def test_no_skill_scores_at_chance() -> None:
    failed, _ = example(0, 8)
    same = np.full(300, 0.1)
    assert roc_auc(failed, same) == 0.5
    assert pr_auc(failed, same) == pytest.approx(failed.mean())
    assert recall_at(0.2)(failed, same) == pytest.approx(0.2)
    assert mcc(failed, np.zeros(300, dtype=bool)) == 0


def test_repeats_do_not_narrow_the_interval() -> None:
    """Ten copies of one repeat hold no more evidence than one."""
    failed, score = example(1, 8)
    flagged = score > 0.35
    once = estimate_all(failed, score[None], flagged[None], ONE, resamples=200, seed=0)
    ten = estimate_all(
        failed, np.tile(score, (10, 1)), np.tile(flagged, (10, 1)), ONE, resamples=200, seed=0
    )
    for name, value in once.items():
        assert (ten[name].low, ten[name].high) == pytest.approx((value.low, value.high))
        assert value.low <= value.value <= value.high


def test_interval_covers_the_truth_about_as_often_as_claimed() -> None:
    """True AUC is known here: about 0.76 for a one-standard-deviation shift."""
    rng = np.random.default_rng(0)
    covered = 0
    for run in range(60):
        failed = np.arange(300) < 30
        score = rng.normal(failed.astype(float))
        estimate = estimate_all(
            failed, score[None], (score > 1)[None], ONE, resamples=200, seed=run
        )["roc_auc"]
        covered += estimate.low <= 0.7602 <= estimate.high
    assert covered >= 52


def test_fold_comparison_is_wider_than_the_naive_interval() -> None:
    rng = np.random.default_rng(0)
    first, second = rng.normal(0.25, 0.05, 50), rng.normal(0.2, 0.05, 50)
    corrected = compare_folds(first, second, test_to_train=0.25)
    naive = compare_folds(first, second, test_to_train=0.0)
    assert corrected.value == pytest.approx((first - second).mean())
    assert corrected.high - corrected.low > 3 * (naive.high - naive.low)


def test_estimate_reads_clearly() -> None:
    assert str(Estimate(0.1234, 0.1, 0.2)) == "0.123 (0.100 to 0.200)"
