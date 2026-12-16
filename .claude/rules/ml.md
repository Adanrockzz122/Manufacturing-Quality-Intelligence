---
paths:
  - "src/**/*.py"
  - "tests/**/*.py"
---

# Python and ML rules

- Fit anything learned (encoders, imputers, selectors, calibrators, thresholds) on training folds only.
- Never build features from the label, from neighbouring rows' labels, or from `part_id`.
- Prefer the simplest model whose result is within the uncertainty of the best one.
- Training and serving call the same feature code in `src/mqi/features`.
- The final holdout is scored once per release candidate, never used for tuning.
- Accuracy is not a success metric here. Report MCC, PR-AUC and recall at a fixed inspection budget, each with an interval.
- Set seeds explicitly, and write a run manifest for every model that gets quoted anywhere.
- Unit tests use the synthetic fixture. Never base a model-quality claim on it.
