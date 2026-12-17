# Analytics

What the product can say about SECOM, and how far each number can be trusted. Built by `uv run python -m mqi.analytics build`, which writes seven tables to `artifacts/analytics/`.

| Table | Holds |
|---|---|
| `weekly_failures` | Failure rate per week, with intervals |
| `periods` | The eight time periods: dates and failure rates |
| `signal_summary` | One row per signal: gaps, link to failure within periods, drift |
| `signal_by_period` | Spread, gaps and shift of each signal in each period |
| `shifts` | How many signals moved away from everything seen before |
| `model_health` | Predicted against actual failures for each scoring model |
| `capacity` | Failures found at each inspection capacity |

These tables use all 1,567 parts. That is sound now that the holdout has been scored, but none of these numbers may be used to change the model.

## Failure rate

It did not simply fall. After the drop in late August it rose again to 10.2% (6.7% to 15.2%) between 29 September and 6 October, inside the holdout, and then fell back to 2.1%. The model, fitted before that, did not anticipate it.

## Signals linked to failure

Within periods, 14 signals stand out across the whole data. They include all eight found in the first 70% except S198, which belongs to the same group as S334 and S470. So these links persisted into parts that were not used to find them, though partly by construction, because the earlier parts are included here too. Each is weak on its own, with an AUC of 0.60 to 0.62.

## Shifting signals

Each period is compared with everything before it, using the population stability index. A signal counts as shifted if the index is above 0.2 and the change is unlikely to be chance.

- Between 147 and 264 of about 590 signals shift in every period.
- **Being measured more or less often counts as a shift.** Missing values have a bin of their own in the index. In the last period, 90 of the 264 shifted signals changed by more than 10 points in how often they were measured, and so did 9 of the 10 largest. Several went from 73% missing to 8%. The Overview says so, and shows both shares.
- The process never settles. That is the most consistent finding in this data, and a likely reason why a model fitted on the past struggled.
- The test treats parts as independent, but parts made close together are alike. The counts are therefore too high as a measure of surprise, and are best compared with each other.

## Model health

| Scored by a model fitted on earlier parts | Parts | Failures | Predicted rate | Actual rate | ROC-AUC |
|---|---|---|---|---|---|
| First later window | 352 | 11 | 11.6% | 3.1% | 0.511 (0.303 to 0.692) |
| Second later window | 353 | 11 | 6.2% | 3.1% | 0.668 (0.447 to 0.856) |
| Holdout | 392 | 24 | 4.6% | 6.1% | 0.539 (0.425 to 0.650) |

No interval excludes chance, and the predicted rates lag behind the real ones. In live use this would be seen late, because results arrive after testing.

## Simulated policy value

The simulator needs every cost from the user and has no defaults, because SECOM contains no costs. It uses the share of failures the model found on the holdout, with its interval, and always shows random inspection beside it.

**With today's model, random inspection comes out ahead at a 20% budget,** whenever catching a failure is cheaper than letting it escape. The model found only 17% of failures there. The simulator says so rather than hiding it. It assumes that an inspected failure is always caught.

## Harder questions

Two claims lead the product: signals shift in every period, and 14 signals are linked to failure. Both were found with tests that treat parts as independent, or on data already explored. The checks below were written and committed before they were first run.

### 1. Do the links hold in parts that were not used to find them?

- **Signals:** the eight found in the earliest 70% of parts, listed in [EDA_FINDINGS.md](EDA_FINDINGS.md#3-some-signals-do-carry-information). All read higher in failed parts.
- **Data:** the remaining 471 parts, in three periods.
- **Test:** the average effect of the eight, compared with shuffling results within periods 10,000 times. One test, in the direction already found.
- **Reading:** below p = 0.05 the links replicate as a group. Otherwise the product must stop calling them linked without that warning.
- **Not fully blind:** the table of 14 linked signals uses all parts and includes seven of the eight, so some carry-over was already visible.

### 2. Is each period really different, or is any stretch of parts unusual?

- **Comparison:** the timeline so far is cut into runs of 28 consecutive parts. Random runs, as many as fill a period, stand in for the period, 400 times. This keeps the likeness between neighbours. Runs of 14 and 49 show how much the choice matters.
- **Reading:** if a period has more shifted signals than 97.5% of these stand-ins, it stands out. If not, its count says only that the process wanders all the time, and the product must not present it as news.

### 3. How many shifts are only changes in how often a signal is measured?

- **Comparison:** the same index on measured values alone, with a Bonferroni limit.
