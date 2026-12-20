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

## Signals that differed in failed parts

Within periods, 14 signals differ between failed and passed parts across the whole data. Each difference is weak, with an AUC of 0.60 to 0.62.

**They did not last.** The eight signals found in the earliest 70% of parts show no difference in the parts made after them: an average AUC of 0.506 (0.440 to 0.576). See [below](#1-do-the-links-hold-in-parts-that-were-not-used-to-find-them). An earlier version of this page said that the links persisted, because seven of the eight are also among the 14. That was wrong: the 14 were found in data that includes the earlier parts.

## Shifting signals

Each period is compared with everything before it, using the population stability index. A signal counts as shifted if the index is above 0.2 and the change is unlikely to be chance.

- Between 147 and 264 of about 590 signals shift in every period.
- **Being measured more or less often counts as a shift.** Missing values have a bin of their own in the index. In the last period, 90 of the 264 shifted signals changed by more than 10 points in how often they were measured, and so did 9 of the 10 largest. Several went from 73% missing to 8%. The Overview says so, and shows both shares.
- The process never settles. That is the most consistent finding in this data, and a likely reason why a model fitted on the past struggled.
- The test treats parts as independent, but parts made close together are alike. The counts stay far above what that likeness explains: see [below](#2-is-each-period-really-different-or-is-any-stretch-of-parts-unusual).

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

Two claims lead the product: signals shift in every period, and 14 signals are linked to failure. Both were found with tests that treat parts as independent, or on data already explored. The checks below were written and committed (`dce414e`) before they were first run. The record is [results/robustness.json](results/robustness.json).

### 1. Do the links hold in parts that were not used to find them?

- **Signals:** the eight found in the earliest 70% of parts, listed in [EDA_FINDINGS.md](EDA_FINDINGS.md#3-some-signals-do-carry-information). All read higher in failed parts.
- **Data:** the remaining 471 parts, in three periods.
- **Test:** the average effect of the eight, compared with shuffling results within periods 10,000 times. One test, in the direction already found.
- **Reading:** below p = 0.05 the links replicate as a group. Otherwise the product must stop calling them linked without that warning.
- **Not fully blind:** the table of 14 linked signals uses all parts and includes seven of the eight, so some carry-over was already visible.

**Result: they do not replicate.** The average AUC is 0.506 (0.440 to 0.576), and shuffling gives as much with probability 0.44. The 471 parts hold 26 failures. That is few, but enough to have seen the effect originally found: each signal then had an AUC of 0.63 to 0.65, and the interval ends at 0.576. The interval was added after the first run. The test and its reading were not changed.

### 2. Is each period really different, or is any stretch of parts unusual?

- **Comparison:** the timeline so far is cut into runs of 28 consecutive parts. Random runs, as many as fill a period, stand in for the period, 400 times. This keeps the likeness between neighbours. Runs of 14 and 49 show how much the choice matters.
- **Reading:** if a period has more shifted signals than 97.5% of these stand-ins, it stands out. If not, its count says only that the process wanders all the time, and the product must not present it as news.

**Result: every period stands out,** for every run length.

| Period | Signals shifted | Expected, runs of 28 | Runs of 14 | Runs of 49 | Shifted in measured values alone |
|---|---|---|---|---|---|
| 2 | 217 | 31 (11 to 135) | 16 (4 to 79) | 53 (24 to 210) | 176 |
| 3 | 152 | 20 (6 to 72) | 8 (1 to 32) | 36 (12 to 106) | 142 |
| 4 | 147 | 19 (4 to 70) | 8 (1 to 30) | 40 (11 to 109) | 139 |
| 5 | 209 | 20 (4 to 71) | 7 (0 to 33) | 50 (13 to 133) | 182 |
| 6 | 199 | 20 (6 to 84) | 6 (0 to 34) | 45 (12 to 136) | 183 |
| 7 | 206 | 17 (3 to 79) | 5 (0 to 31) | 44 (13 to 130) | 190 |
| 8 | 264 | 24 (5 to 95) | 7 (0 to 47) | 54 (18 to 150) | 204 |

The process changes in ways that last longer than a stretch of neighbouring parts. The product shows the first expected range beside each count.

### 3. How many shifts are only changes in how often a signal is measured?

- **Comparison:** the same index on measured values alone, with a Bonferroni limit. The last column above gives the result: between 139 and 204 signals shift in their values alone.

## When did it change?

Added after version 1.0.0. Built into `artifacts/analytics/` as JSON documents, and shown on the Changes screen.

| Question | Method | How it was checked |
|---|---|---|
| When did a signal change? | The strongest cut of its ranks, kept if at most 1% of reorderings of its runs of 28 parts have one as strong. Repeated on each side | On series that wander but never change, 1% were dated, for four strengths of likeness between neighbours. A planted step of half a standard deviation was found in 99 of 100, and its range held the true date in 97 |
| Which changes came together? | Dates within 14 parts of each other, counted in families of signals. The limit is passed by 5% of random scatters | 3 of 60 random scatters gave an event |
| Are there lasting states? | Runs of 28 parts grouped by the median rank of one signal per family, kept if two halves of the families agree (0.80 or more) | Independent noise gives none. A planted change of level gives two |
| When did the failure rate change? | The same cut, on passed and failed. Beside it, a CUSUM chart that looks only backwards | A planted rise rings within 60 parts |

**What SECOM shows**

- 306 of 474 varying signals have at least one dated change. At the limit used, about five would by chance.
- **Two dates stand out:** around 13 August, 33 signals in 19 families, only just past the limit of 19; and around 4 September, 44 signals in 32 groups.
- Two operating states are found again by both halves of the signals. The boundary is at the second event. Three or more states are not found again. A steady drift could also look like two states.
- The failure rate fell around 21 August, from 14.5% to 4.4%, with a range from 5 to 29 August. That is before the second event and after the first. Nothing here connects them.
- Of 35 groups of signals that go missing together, eight changed how often they are measured.

Every one of these looks at the whole record, so they describe it. None was used to change the model.

## Questions the user asks

Control charts, comparisons and alert rules are worked out on request, from the same functions as the published results.

| Part | How it was checked |
|---|---|
| Run lengths of the three charts | Against published ones, for example 370 and 43.9 parts for a three-spread chart |
| Limits fitted to the data | On wandering series, textbook limits gave 23 to 47 false alarms in 800 parts for the two charts with a memory. Fitted ones gave 3 to 6, where about 2 would be ideal |
| Any stretch against any other | The eight published counts come out exactly. The quick expected counts are within 3 of the published ones, which take minutes |
| Alert rules | The same runs of parts in random orders say what a rule does by chance |
| Time machine | Changing every later part changes nothing at an earlier checkpoint |

**What the time machine shows.** The event around 4 September stood out by 11 September, seven days later, and in every look after that. The one around 13 August came and went. That agrees with its narrow margin in the whole record.

## Which method finds changes soonest?

Written on 2026-12-18, before the comparison was run. **It was not committed before the results were read,** as it should have been: a style check refused the commit, and that was noticed too late. The plan below was not changed after the run, but only this note vouches for that. The record is [results/league.json](results/league.json).

- **Question:** at the same false alarm rate, which of six methods finds a planted change most often, and after how few parts?
- **Background:** one signal from each family with at least 800 readings. Its own runs of 14 parts are put in a random order, so it varies like the real signal but holds no lasting change.
- **Faults:** a step, a slope, more noise, and a sensor that hangs. Four sizes each.
- **Methods:** stability index, Kolmogorov-Smirnov, energy distance, rank shift, EWMA, and change of spread. Each compares 14, 28, 56 or 112 new parts with 392 earlier ones.
- **Fairness:** each method's limit is set on 1,000 backgrounds without a fault, so that 5% pass it. Another 1,000 check that rate.
- **Reading:** a method is better than the stability index in use if its interval lies above the index's, for most combinations of fault, size and length in which either finds between 10% and 90%.
- **Consequence:** none by itself. Replacing the published method would change headline figures, so it is the owner's decision.

**Result: no method is better by this reading, so the stability index stays.**

| Against the stability index | Better | Worse | Combinations that count |
|---|---|---|---|
| Change of spread | 14 | 22 | 47 |
| Rank shift | 11 | 19 | 43 |
| EWMA | 7 | 31 | 49 |
| Kolmogorov-Smirnov | 6 | 6 | 39 |
| Energy distance | 0 | 47 | 52 |

- All six kept their false alarm rate: between 5.0% and 5.5% on the backgrounds that checked it.
- The index is rarely the best at any one fault, and never blind. Rank shift finds small moves of the level sooner and misses a change of spread entirely. Change of spread is the reverse.
- A move of one spread is found in 72% of cases after 28 parts, and a move of a quarter of a spread in 24% after 112. Smaller or shorter changes mostly go unnoticed.
- The methods meet only the faults that were planted.

## Challenging a claim

The sceptic asks any claim of two kinds the same questions: could it be chance, is it only the calendar, is it one of many tries, do clusters explain it, did it last, and is it a repeat. The verdict is the first failure. All questions are asked either way.

- On synthetic data without a link, none of 240 claims about failed parts survived, and none of 120 about shifts. A planted link survived 12 times out of 12.
- On SECOM it rejects S060, the model's favourite signal, for the reason found by hand in the audit: an AUC of 0.658 in the first 1,096 parts and 0.477 in the 471 after them.
- It says "cannot be settled" where later parts point the same way but hold too few failures to confirm it, as for S206.
- Surviving is not proof of a cause, and challenging many claims is itself a search. The screen counts them.

## All signals at once

One signal stands for each family. The distance of a part from usual takes in how the families move together, with a shrunken covariance.

| Limits set | False alarms on unseen parts of the same stretch |
|---|---|
| The textbook way: a residual chart, with its limit from the parts it learned from | 91.8% |
| On parts left out while learning, in runs of 14 | 0.6%, where 1% is the aim |

Against the first 391 parts, a growing share of later ones lies beyond the limit: 11% overall. Against the parts just before, 1 to 3% do. So the process moves away slowly, and sudden odd parts are few.

## Two studies of the model, planned before they were run

Written and committed on 2026-12-18 before either study was first run. Neither changes the model, its criteria, its evaluation or its published results. Both fit models on development parts only, and neither reads a result of a holdout part. The code is `src/mqi/models/studies.py`.

### How sure is each risk score?

- **Question:** how much would a holdout part's rank move if the published model had been fitted again on slightly different development parts?
- **Method:** the calibrated LightGBM, fitted 40 times on development parts drawn with replacement. Each fit scores the 392 holdout parts. Each part gets the 5th and 95th percentile of its rank and risk.
- **Reading:** a part's rank is called stable if that range spans fewer than 40 places, a tenth of the queue. The screen gives the share of stable parts in the top 20%.
- **What it cannot say:** whether the ranges are right. That would need the holdout results, which are not read.

### Would refitting have coped better?

- **Question:** the process kept changing. Would a model that was refitted, or that learned only from recent parts, have ranked later parts better?
- **Method:** the chosen kind of model, LightGBM with its usual settings, so that only its training parts differ. The development parts after the first 40% are cut into 4 blocks. Three ways of keeping it up to date: never refit, refit before each block on everything so far, refit on the latest 470 parts only. Each block is scored by the model the policy would have had then.
- **Measures:** ROC-AUC within the 4 blocks, and the share of failures in the riskiest 20%, each with a 95% interval from 1,000 resamples of parts.
- **Reading:** a way is better than never refitting if the interval of its difference in ROC-AUC lies wholly above zero. With 22 failures in those blocks, the likely answer is that no difference can be told.
- **Consequence:** none for the published model. Its holdout has been used, so no change could be confirmed on SECOM.
