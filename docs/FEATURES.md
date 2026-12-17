# Feature preparation

## Rule, fixed before any result was seen

Each change is made alone and compared with a minimal preparation, on the same 50 folds. The measure is the change in PR-AUC with its 95% interval, corrected for overlapping training sets.

- **A step that adds something** (missing-value flags, ranks) is kept only if the whole interval is above zero, for the model it would be used with.
- **A step that removes signals** (mostly empty, redundant, or weak ones) makes the model simpler and easier to explain. It is kept if the estimated change is no worse than -0.01.
- With 80 failures most intervals will include zero. That is a reason to choose the simpler option, not to pick the highest number.

## Steps compared

| Change | What it does |
|---|---|
| `drop_mostly_empty` | Drops signals missing for more than half of the parts |
| `drop_redundant` | Keeps one signal from each group with a rank correlation of 0.95 or more |
| `keep_40`, `keep_20` | Keeps the signals most related to failure |
| `missing_flags` | Adds a column saying whether each signal was missing |
| `by_rank` | Replaces values by their rank, which tames extreme values |

The minimum fills gaps with the median and drops constant signals. Every step learns from training parts only.

## Results

Run on 2026-12-17, on the 1,175 development parts. The details are in [results/ablation.json](results/ablation.json).

### Logistic regression

Minimum preparation: PR-AUC 0.126 (0.092 to 0.180).

| Change | Change in PR-AUC | ROC-AUC within periods | Decision |
|---|---|---|---|
| Drop mostly empty signals | -0.000 (-0.009 to +0.009) | 0.558 | Keep |
| Drop redundant signals | +0.002 (-0.011 to +0.014) | 0.551 | Keep |
| Keep 40 signals | +0.000 (-0.047 to +0.048) | 0.551 | Allowed |
| Keep 20 signals | +0.008 (-0.045 to +0.061) | 0.570 | Allowed |
| Add missing-value flags | -0.001 (-0.019 to +0.018) | 0.558 | Reject |
| Use ranks | +0.043 (-0.012 to +0.098) | 0.605 | Reject |

### Random forest

Minimum preparation: PR-AUC 0.177 (0.131 to 0.245).

| Change | Change in PR-AUC | ROC-AUC within periods | Decision |
|---|---|---|---|
| Drop mostly empty signals | +0.003 (-0.053 to +0.058) | 0.640 | Keep |
| Drop redundant signals | -0.002 (-0.059 to +0.056) | 0.640 | Keep |
| Keep 40 signals | -0.030 (-0.093 to +0.033) | 0.639 | Reject |
| Keep 20 signals | -0.051 (-0.110 to +0.009) | 0.611 | Reject |
| Add missing-value flags | -0.001 (-0.043 to +0.042) | 0.648 | Reject |
| Use ranks | +0.002 (-0.007 to +0.011) | 0.646 | Reject |

## What was decided

The standard preparation fills gaps with the median, then drops signals that are constant, more than half empty, or redundant. On the development parts this leaves 291 of 590 signals. The exact set is learned again in every training fold.

- **The random forest uses the standard preparation with no further selection.** Cutting to 20 or 40 signals looks harmful. The useful information is spread thinly over many signals.
- **The logistic regression may also keep only 20 signals.** It does no worse, and is far easier to explain.
- **Missing-value flags are left out.** This agrees with the exploration, which found that missing values say little about failure.
- **Ranks are left out, narrowly.** They gave the logistic regression the largest gain of any change, but the interval includes zero, and the rule was set to avoid acting on such results. It is the best lead if more data ever becomes available.

## Limits

- Steps were tested one at a time, not in combination.
- With 80 failures, effects smaller than about 0.05 in PR-AUC cannot be seen.

```powershell
uv run python -m mqi.models.ablation
```

This takes about 21 minutes on this machine.
