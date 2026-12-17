"""Steps that drop signals. Each learns what to drop from the training parts only."""

from typing import Self

import numpy as np
from scipy import sparse, stats
from sklearn.base import BaseEstimator
from sklearn.feature_selection import SelectorMixin
from sklearn.utils.validation import check_is_fitted, validate_data


class SparseSignalFilter(SelectorMixin, BaseEstimator):
    """Drop signals that are missing for more than a given share of parts."""

    def __init__(self, max_missing: float = 0.5) -> None:
        self.max_missing = max_missing

    def fit(self, X: np.ndarray, y: np.ndarray | None = None) -> Self:
        X = validate_data(self, X, ensure_all_finite="allow-nan")
        self.support_ = np.isnan(X).mean(axis=0) <= self.max_missing
        return self

    def _get_support_mask(self) -> np.ndarray:
        check_is_fitted(self)
        return self.support_

    def __sklearn_tags__(self):  # type: ignore[no-untyped-def]
        tags = super().__sklearn_tags__()
        tags.input_tags.allow_nan = True
        return tags


class RedundantSignalFilter(SelectorMixin, BaseEstimator):
    """Keep the first signal of every group linked by strong rank correlation."""

    def __init__(self, threshold: float = 0.95) -> None:
        self.threshold = threshold

    def fit(self, X: np.ndarray, y: np.ndarray | None = None) -> Self:
        X = validate_data(self, X)
        correlation = np.abs(np.atleast_2d(np.corrcoef(stats.rankdata(X, axis=0), rowvar=False)))
        linked = sparse.csr_matrix(correlation >= self.threshold)
        _, self.groups_ = sparse.csgraph.connected_components(linked, directed=False)
        _, first = np.unique(self.groups_, return_index=True)
        self.support_ = np.isin(np.arange(X.shape[1]), first)
        return self

    def _get_support_mask(self) -> np.ndarray:
        check_is_fitted(self)
        return self.support_
