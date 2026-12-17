"""Assemble preprocessing from a description, so that variants can be compared."""

from dataclasses import dataclass

from sklearn.base import BaseEstimator
from sklearn.feature_selection import SelectKBest, VarianceThreshold, f_classif
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import QuantileTransformer, StandardScaler

from mqi.features.filters import RedundantSignalFilter, SparseSignalFilter

Steps = list[tuple[str, BaseEstimator]]


@dataclass(frozen=True)
class Preparation:
    """What to do to the signals before a model sees them. The default is the minimum."""

    max_missing: float | None = None
    missing_flags: bool = False
    redundancy: float | None = None
    by_rank: bool = False
    keep: int | None = None
    scale: bool = False

    def steps(self) -> Steps:
        """Unfitted steps, in order. All of them learn from training parts only."""
        steps: Steps = []
        if self.max_missing is not None:
            steps.append(("drop_sparse", SparseSignalFilter(self.max_missing)))
        # A signal can be empty within one fold. It is kept here and dropped as constant next.
        steps += [
            (
                "impute",
                SimpleImputer(
                    strategy="median",
                    keep_empty_features=True,
                    add_indicator=self.missing_flags,
                ),
            ),
            ("drop_constant", VarianceThreshold()),
        ]
        if self.redundancy is not None:
            steps.append(("drop_redundant", RedundantSignalFilter(self.redundancy)))
        if self.by_rank:
            steps.append(
                ("rank", QuantileTransformer(n_quantiles=200, output_distribution="normal"))
            )
        if self.scale:
            steps.append(("scale", StandardScaler()))
        if self.keep is not None:
            steps.append(("select", SelectKBest(f_classif, k=self.keep)))
        return steps


# Chosen in Batch 6 by the rule in docs/FEATURES.md.
STANDARD = Preparation(max_missing=0.5, redundancy=0.95)
