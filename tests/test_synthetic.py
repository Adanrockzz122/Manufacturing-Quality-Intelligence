import pandas as pd

from mqi.data import synthetic
from mqi.data.columns import COLUMNS, FAILED, TESTED_AT
from mqi.data.synthetic import synthetic_parts


def test_same_seed_gives_the_same_parts() -> None:
    pd.testing.assert_frame_equal(synthetic_parts(seed=3), synthetic_parts(seed=3))
    assert not synthetic_parts(seed=3).equals(synthetic_parts(seed=4))


def test_planted_properties() -> None:
    parts = synthetic_parts()
    assert list(parts.columns) == COLUMNS
    assert parts[TESTED_AT].is_monotonic_increasing
    assert parts[FAILED].mean() == synthetic.FAILURE_RATE

    by_result = parts.groupby(FAILED)[synthetic.PREDICTIVE].mean()
    assert by_result[True] - by_result[False] > 1.5
    assert parts[synthetic.DRIFTING].corr(parts.index.to_series()) > 0.95
    assert parts[synthetic.CONSTANT].nunique() == 1
    assert parts[synthetic.MOSTLY_MISSING].isna().mean() > 0.8
    assert parts[synthetic.DUPLICATE].equals(parts[synthetic.DUPLICATED])
