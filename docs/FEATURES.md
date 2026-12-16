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
