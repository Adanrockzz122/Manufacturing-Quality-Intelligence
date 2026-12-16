---
paths:
  - "src/**/*.py"
  - "tests/**/*.py"
---

# Python and ML rules

- Fit anything learned (encoders, imputers, selectors, calibrators, thresholds) on training folds only.
- Never build features from `Response`, from neighbouring rows' labels, or from `Id` order.
- Training and serving call the same feature code in `src/mqi/features`.
- The final holdout is scored once per release candidate, never used for tuning.
- Accuracy is not a success metric here. Report MCC, PR-AUC and recall at a fixed inspection budget.
- Set seeds explicitly, and write a run manifest for every model that gets quoted anywhere.
- Scan data lazily (Polars). Never load a full raw CSV into memory.
- Tests use synthetic data only, so CI never needs Bosch data.
