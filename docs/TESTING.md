# Testing strategy

## Now

| Check | Command |
|---|---|
| Everything that needs no real data or database | `uv run python scripts/check.py` |
| One test file | `uv run pytest tests/test_config.py` |
| Facts about the real data | `uv run pytest -m secom`, after `uv run python -m mqi.data` |
| Database | `uv run pytest -m database`, after starting it as in [RUNBOOK.md](RUNBOOK.md) |
| Interface: format, lint, types, components | `pnpm --dir frontend check` |
| Interface in three browsers | `pnpm --dir frontend e2e` |
| Online demo | `pnpm --dir frontend demo:check` and `demo:test`, as in [HOSTING.md](HOSTING.md#publishing) |

On 2026-12-20 there were 480 Python tests, of which 104 need the database and 6 the real data, and 119 component tests. The browser tests add 136 for the interface and 7 for the demo, each run in three browser engines where it applies. CI runs all of them on every pull request.

The full run covers repository hygiene, lint, formatting, types, module boundaries and tests. Pre-commit runs all of these except boundaries and tests on each commit.

The hygiene check confirms the required documents exist, internal links resolve, every roadmap batch is complete, and no data, oversized files or recognisable secrets would be committed. Its secret patterns are a safety net, not a full scanner.

## Layers

| Layer | Tool | Covers | From |
|---|---|---|---|
| Unit | pytest | Transformations, metrics, simulator arithmetic | Batch 1 |
| Data contract | Pandera | Column names, types, ranges, row alignment | Batch 3 |
| Leakage | pytest | See below | Batch 5 |
| Model behaviour | pytest | Reproducibility, beats baseline on planted signal | Batch 5 |
| API | pytest | Contracts, errors, paging, hostile input | Batch 11 |
| Database | pytest against PostgreSQL | Migrations, loader | Batch 10 |
| Component | Vitest | Logic and states | Batch 12 |
| Product | Playwright against the containers | The real API and data, starting from empty, restarting | Batch 16 |
| Online demo | Pyodide and Playwright | The browser's answers against the real API, and the demo as a visitor meets it | Batch 28 |
| End to end | Playwright in Chromium, Firefox and WebKit, with axe | Main journeys, accessibility, colours as drawn | Batch 12 |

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
| Final holdout, the latest 25% | 24 | about ±0.12 |
| One fold of ten | about 10 | about ±0.19 |

So a single split proves little, and models closer than a few hundredths cannot be told apart.

### Protocol

The reasons for the choices below are D-008 and D-012 in [DECISIONS.md](DECISIONS.md).

1. **Set aside** the latest 25% of parts as the final holdout.
2. **Compare models** on the rest with repeated stratified cross-validation: 5 folds, 10 repeats, the same splits for every model.
3. **Nest the choices.** Imputation, scaling, selection, resampling, tuning, calibration and thresholds are all fitted inside the training folds.
4. **Check later production** with two expanding windows, training first on the earliest 40%. If this disagrees with step 2, it carries more weight.
5. **Separate skill from timing.** Every model must beat a baseline that knows only the date. Results are also given within eight time periods.
6. **Score the holdout once**, for the chosen model and the baselines together.

### Running it

The code is in `mqi.models`, and writes one manifest per model to `artifacts/runs/`:

```powershell
uv run python -m mqi.models
```

Results are in [MODEL_CARD.md](MODEL_CARD.md). To confirm that a result reproduces:

```powershell
uv run python -m mqi.models --reproduce docs/results/baselines/logistic_regression.json
```

### Reporting

- PR-AUC, ROC-AUC, MCC, balanced error rate, Brier score, and recall at a 10% and 20% inspection budget.
- Bootstrap intervals that resample parts. Repeats reuse the same parts, so 50 fold scores are never treated as 50 independent results.
- Model differences use paired comparisons that correct for overlapping training sets.
- A permutation test: the whole pipeline is rerun after shuffling signals between parts of the same period, to show what chance and timing alone would give.
- Baselines: no skill, time only, logistic regression, and random forest.

### Choosing a model

Fixed on 2026-12-17, before any candidate was run.

**Candidates,** simplest first, all with the standard preparation from [FEATURES.md](FEATURES.md):

1. Logistic regression on 20 selected signals.
2. Random forest, 100 trees.
3. LightGBM, shallow and strongly regularised, tuned over four settings inside each training fold.

**Rare failures.** Class weights, undersampling and SMOTE are each compared with doing nothing, for both tree models. One is adopted only if its whole PR-AUC interval is above zero.

**Choice.** Candidates must meet every go or no-go criterion below. Among those, the simplest one within one standard error of the best PR-AUC is chosen. If none qualifies, the result is no-go.

**Calibration.** The chosen model is also tried with sigmoid calibration. It is used if the Brier score is no worse and PR-AUC falls by no more than 0.01.

**Holdout.** Scored once, after everything above is settled, for the chosen model and the baselines together. The code refuses a second run. It is too small to decide alone, so it cannot rescue a failed model. If it clearly contradicts the development results, that is reported as a reason for no-go.

How the holdout will be read, written before it was scored. It uses the chosen model's ROC-AUC, whose interval should be about ±0.12 wide:

| Reading | Condition |
|---|---|
| Supports | The whole interval is above 0.5 |
| Contradicts | The whole interval is below 0.631, LightGBM's result within periods in development |
| Inconclusive | Anything else |

### Decision points

**After Batch 5, feasibility.** If no baseline can be told apart from shuffled signals, stop and discuss before investing in complex models. **Passed:** the random forest can.

**After Batch 7, go or no-go.** Set now, so results cannot move the bar. Go requires all of:

1. The lower end of the PR-AUC interval is above the failure rate, and the permutation test gives p < 0.01.
2. At a 20% inspection budget, the lower end of the recall interval is above 20%, which random inspection would achieve.
3. The expanding-window results point the same way.
4. The lower end of the PR-AUC advantage over the time-only baseline is above zero (D-012).

A complex model must also beat logistic regression beyond the uncertainty, or logistic regression is used. The holdout is reported as a consistency check, since it is too small to decide alone.

**Result:** LightGBM met all of these, some narrowly. The holdout was inconclusive, and at chance in practice. See [MODEL_CARD.md](MODEL_CARD.md) and D-013.

## Rules

- Unit tests use the synthetic fixture and never the network. A separate CI job runs the pipeline on SECOM, downloaded once, checked by checksum and cached.
- Tests that need the real data fail when it is missing, so they cannot be skipped unnoticed.
- Warnings are errors in tests.
- Coverage of `features`, `models` and `analytics` together must stay at 85% or more. `scripts/check.py` enforces it. No target elsewhere.
- A bug fix starts with a failing test.
