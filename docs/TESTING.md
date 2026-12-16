# Testing strategy

## Now

| Check | Command |
|---|---|
| Everything CI runs | `uv run python scripts/check.py` |
| One test file | `uv run pytest tests/test_config.py` |
| Facts about the real data | `uv run pytest -m secom`, after `uv run python -m mqi.data` |

The full run covers repository hygiene, lint, formatting, types, module boundaries and tests. Pre-commit runs all of these except boundaries and tests on each commit.

The hygiene check confirms the required documents exist, internal links resolve, every roadmap batch is complete, and no data, oversized files or recognisable secrets would be committed. Its secret patterns are a safety net, not a full scanner.

## Planned layers

| Layer | Tool | Covers | From |
|---|---|---|---|
| Unit | pytest | Transformations, metrics, simulator arithmetic | Batch 1 |
| Data contract | Pandera | Column names, types, ranges, row alignment | Batch 3 |
| Leakage | pytest | See below | Batch 5 |
| Model behaviour | pytest | Reproducibility, beats baseline on planted signal | Batch 5 |
| API | pytest, httpx | Contracts, errors, paging | Batch 11 |
| Database | pytest against PostgreSQL | Migrations, loader | Batch 10 |
| Component | Vitest | Logic and states | Batch 12 |
| End to end | Playwright with axe | Main journeys, accessibility | Batch 13 |

## Leakage tests

All five are in place, in `tests/test_split.py` and `tests/test_evaluate.py`. One more test makes the mistake in number 4 on purpose, and confirms that pure noise then scores far above chance.

1. Shuffling the labels must drop performance to chance.
2. Every training timestamp must precede every holdout timestamp.
3. No feature may depend on the label, neighbouring rows or `part_id`.
4. Feature selection must run inside each fold. On pure noise, the pipeline must score at chance.
5. Features for one part must be identical whether computed alone or in a batch.

## Model evaluation

### What 104 failures allow

Calculated with the Hanley-McNeil approximation. The holdout row uses the count measured in Batch 2:

| Scored on | Failures | 95% interval around an AUC of 0.70 |
|---|---|---|
| All parts | 104 | about ±0.06 |
| Final holdout, the latest 20% | 17 | about ±0.14 |
| One fold of ten | about 10 | about ±0.19 |

So a single split proves little, and models closer than a few hundredths cannot be told apart.

### Protocol

D-012 in [DECISIONS.md](DECISIONS.md) proposes changes to this protocol, because failures were much more common early on.

1. **Set aside** the latest 20% or so as the final holdout. Fix the date from failure counts alone.
2. **Compare models** on the rest with repeated stratified cross-validation: 5 folds, 10 repeats, the same splits for every model.
3. **Nest the choices.** Imputation, scaling, selection, resampling, tuning, calibration and thresholds are all fitted inside the training folds.
4. **Check later production** with expanding time windows. A model that only works on shuffled data fails here.
5. **Score the holdout once**, for the chosen model and the baselines together.

### Running it

The code is in `mqi.models`, and writes one manifest per model to `artifacts/runs/`:

```powershell
uv run python -m mqi.models --holdout-share SHARE --windows N --first-train-share SHARE
```

No option has a default, because all three are decisions (D-012). The command has been run on synthetic data only. To confirm that a result reproduces:

```powershell
uv run python -m mqi.models --reproduce artifacts/runs/logistic_regression.json
```

### Reporting

- PR-AUC, ROC-AUC, MCC, balanced error rate, Brier score, and recall at a 10% and 20% inspection budget.
- Bootstrap intervals that resample parts. Repeats reuse the same parts, so 50 fold scores are never treated as 50 independent results.
- Model differences use paired comparisons that correct for overlapping training sets.
- A permutation test: the whole pipeline is rerun with shuffled labels to show what chance looks like.
- Baselines: no-skill, logistic regression, and random forest.

### Decision points

**After Batch 5, feasibility.** If no baseline can be told apart from shuffled labels, stop and discuss before investing in complex models.

**After Batch 7, go or no-go.** Set now, so results cannot move the bar. Go requires all of:

1. The lower end of the PR-AUC interval is above the failure rate, and the permutation test gives p < 0.01.
2. At a 20% inspection budget, the lower end of the recall interval is above 20%, which random inspection would achieve.
3. The expanding-window results point the same way.

A complex model must also beat logistic regression beyond the uncertainty, or logistic regression is used. The holdout is reported as a consistency check, since it is too small to decide alone.

## Rules

- Unit tests use the synthetic fixture and never the network. A separate CI job runs the pipeline on SECOM, downloaded once, checked by checksum and cached.
- Tests that need the real data fail when it is missing, so they cannot be skipped unnoticed.
- Warnings are errors in tests.
- Coverage target: 85% on `features`, `models` and `analytics`. No target elsewhere.
- A bug fix starts with a failing test.
