# Model card

Status: LightGBM was chosen by a rule fixed in advance. **On the final holdout it performed no better than chance. It must not be presented as a working failure predictor.**

## Summary

| Question | Answer |
|---|---|
| Is there learnable signal in the development data? | Yes, but modest. Shuffled validation shows it beyond chance and timing |
| Does it carry over to later production? | Not shown. Results there are close to chance, with wide intervals |
| Did the model meet the go criteria? | Yes, all of them, two very narrowly |
| What did the holdout say? | ROC-AUC 0.539 (0.425 to 0.650): inconclusive by the definition set beforehand, and at chance in practice |

## Purpose and limits

The models rank parts from SECOM by their risk of failing in-house line testing. They are built on 1,567 parts from one semiconductor line in 2008. They are a demonstration of method, not a tool for real inspection decisions, and nothing here transfers to another process without new data.

## Data used

Development uses the earliest 75% of parts: 1,175 parts with 80 failures, up to 29 September 2008. The latest 392 parts, with 24 failures, are the holdout. It was scored once, after every choice was final.

## Baseline results

Brackets are 95% intervals. The method is in [TESTING.md](TESTING.md#model-evaluation). "Within periods" compares parts only with others made around the same time, so recognising the date earns nothing there.

### Repeated stratified validation

| Model | PR-AUC | ROC-AUC | ROC-AUC within periods | Failures found at a 20% budget |
|---|---|---|---|---|
| No skill | 0.068 (0.054 to 0.083) | 0.500 (0.500 to 0.500) | 0.500 (0.500 to 0.500) | 0.200 (0.200 to 0.200) |
| Time only | 0.115 (0.087 to 0.152) | 0.665 (0.599 to 0.726) | 0.431 (0.381 to 0.483) | 0.394 (0.305 to 0.485) |
| Logistic regression | 0.132 (0.098 to 0.180) | 0.685 (0.636 to 0.735) | 0.576 (0.525 to 0.631) | 0.409 (0.335 to 0.492) |
| Random forest | 0.177 (0.131 to 0.245) | 0.748 (0.699 to 0.795) | 0.647 (0.593 to 0.698) | 0.491 (0.412 to 0.575) |

| Model | MCC | Balanced error | Brier score |
|---|---|---|---|
| No skill | 0.000 (0.000 to 0.000) | 0.500 (0.500 to 0.500) | 0.063 (0.051 to 0.077) |
| Time only | 0.181 (0.122 to 0.237) | 0.332 (0.282 to 0.383) | 0.062 (0.050 to 0.074) |
| Logistic regression | 0.116 (0.073 to 0.155) | 0.396 (0.361 to 0.432) | 0.068 (0.056 to 0.081) |
| Random forest | 0.179 (0.126 to 0.231) | 0.361 (0.323 to 0.399) | 0.060 (0.049 to 0.071) |

### Later production

Trained on earlier parts and tested on later ones. Only 22 failures are tested here, so the intervals are wide.

| Model | PR-AUC | ROC-AUC | ROC-AUC within periods | Failures found at a 20% budget |
|---|---|---|---|---|
| No skill | 0.031 (0.019 to 0.048) | 0.500 (0.392 to 0.616) | 0.476 (0.414 to 0.533) | 0.200 (0.117 to 0.289) |
| Time only | 0.031 (0.019 to 0.048) | 0.500 (0.392 to 0.616) | 0.476 (0.414 to 0.533) | 0.200 (0.117 to 0.289) |
| Logistic regression | 0.070 (0.025 to 0.182) | 0.556 (0.412 to 0.690) | 0.545 (0.404 to 0.681) | 0.318 (0.118 to 0.500) |
| Random forest | 0.060 (0.028 to 0.135) | 0.605 (0.473 to 0.731) | 0.623 (0.481 to 0.751) | 0.318 (0.125 to 0.533) |

### Is it skill, or chance and timing?

| Model | Shuffle test within periods | PR-AUC above the time-only baseline |
|---|---|---|
| Logistic regression | p = 0.294 | 0.001 (-0.047 to 0.049) |
| Random forest | p = 0.005, the lowest possible with 200 shuffles | 0.064 (0.005 to 0.124) |

## Reading the baseline results

- **There is learnable signal.** The random forest beats both shuffled signals and the time-only baseline.
- **It is modest.** Inspecting the riskiest 20% of parts would find about half of the failures. Choosing at random would find 20%, and knowing only the date about 39%.
- **The logistic regression shows no skill beyond timing,** although its ROC-AUC of 0.685 looks respectable. Judged by that number alone, it would have misled us.
- **Later production is unproven.** The random forest leans the right way, but every interval there includes chance.
- **Two models were tested for skill,** so the random forest's p-value is slightly less striking than it looks. Doubling it, to allow for that, leaves 0.01.

## Feasibility check

The rule was to stop if no baseline could be told apart from shuffled signals. The random forest can, so work continues to Batches 6 and 7.

## Candidates

Chosen by the rule in [TESTING.md](TESTING.md#choosing-a-model), which was committed (`c8a2393`) before any candidate was run.

| Model | PR-AUC | ROC-AUC within periods | Failures found at a 20% budget | Shuffle test | PR-AUC above time alone | Criteria missed |
|---|---|---|---|---|---|---|
| Logistic regression | 0.126 (0.095 to 0.168) | 0.572 (0.519 to 0.629) | 0.416 (0.339 to 0.496) | p = 0.289 | -0.002 (-0.047 to 0.044) | shuffle test, better than time alone |
| Random forest | 0.176 (0.131 to 0.244) | 0.641 (0.581 to 0.693) | 0.503 (0.419 to 0.588) | p = 0.005 | 0.064 (-0.007 to 0.135) | better than time alone |
| LightGBM | 0.187 (0.139 to 0.258) | 0.631 (0.571 to 0.691) | 0.526 (0.442 to 0.613) | p = 0.005 | 0.074 (0.008 to 0.140) | none |

Later production, 22 failures:

| Model | PR-AUC | ROC-AUC within periods | Failures found at a 20% budget |
|---|---|---|---|
| Logistic regression | 0.067 (0.024 to 0.180) | 0.515 (0.360 to 0.657) | 0.318 (0.118 to 0.500) |
| Random forest | 0.065 (0.028 to 0.167) | 0.560 (0.418 to 0.691) | 0.364 (0.174 to 0.556) |
| LightGBM | 0.056 (0.029 to 0.128) | 0.612 (0.468 to 0.744) | 0.409 (0.187 to 0.591) |

## Handling rare failures

| Model | Method | Change in PR-AUC | Brier score |
|---|---|---|---|
| Random forest | Nothing | +0.000 (+0.000 to +0.000) | 0.060 |
| Random forest | Class weights | +0.015 (-0.050 to +0.080) | 0.081 |
| Random forest | Undersampling | +0.001 (-0.064 to +0.067) | 0.093 |
| Random forest | SMOTE | +0.012 (-0.060 to +0.084) | 0.068 |
| LightGBM | Nothing | +0.000 (+0.000 to +0.000) | 0.060 |
| LightGBM | Class weights | +0.011 (-0.019 to +0.042) | 0.108 |
| LightGBM | Undersampling | -0.004 (-0.063 to +0.055) | 0.085 |
| LightGBM | SMOTE | -0.009 (-0.078 to +0.059) | 0.071 |

No method's interval is entirely above zero, so none was adopted. All of them also distort the predicted risks, as the higher Brier scores show.

LightGBM is the only candidate that meets every criterion, and the margins are thin:

- Its PR-AUC advantage over time alone is 0.074 (0.008 to 0.140).
- Its advantage over the logistic regression candidate, which a complex model must also show, is 0.076 (0.004 to 0.148). Against the slightly different logistic baseline from Batch 5, the interval touches zero.
- It is not shown to be better than the random forest: the difference is 0.010 (-0.063 to 0.083).

## Calibration

Sigmoid calibration was adopted by its rule. The Brier score is 0.0597 against 0.0603 without it, and PR-AUC changes by +0.011.

**Calibration changes the model, not only its scale.** It averages five fitted models, so it ranks parts differently. The calibrated model is the one that was scored on the holdout, so its results are the ones to compare with it:

| | Before calibration | Chosen: calibrated |
|---|---|---|
| ROC-AUC within periods, development | 0.631 (0.571 to 0.691) | 0.644 (0.581 to 0.708) |
| ROC-AUC within periods, later windows | 0.612 (0.468 to 0.744) | 0.584 (0.424 to 0.729) |
| Failures found at a 20% budget, later windows | 0.409 (0.187 to 0.591) | 0.273 (0.111 to 0.500) |

- On later production, calibration made every measure of ranking slightly worse, well within the uncertainty. The rule fixed beforehand looked only at development, so this did not count against it. It was not pointed out when the model was chosen.
- The shuffle test was run before calibration only.
- The holdout reading below used 0.631. With 0.644 it would also have been inconclusive.

**The risks are still too high for later production.** There the model predicts 8.9% on average, and 3.1% of parts failed. It learned from the early period, when failures were far more common.

## Holdout

The latest 392 parts with 24 failures, scored once at commit `1c48a15`, which the record calls `b4c4c16` ([why](results/COMMIT_IDS.md)).

| Model | ROC-AUC | PR-AUC | Failures found at a 20% budget | Brier score |
|---|---|---|---|---|
| No skill | 0.500 (0.500 to 0.500) | 0.061 (0.038 to 0.084) | 0.200 (0.200 to 0.200) | 0.058 |
| Time only | 0.500 (0.500 to 0.500) | 0.061 (0.038 to 0.084) | 0.200 (0.200 to 0.200) | 0.058 |
| Logistic regression baseline | 0.613 (0.480 to 0.748) | 0.154 (0.065 to 0.288) | 0.417 (0.207 to 0.630) | 0.056 |
| Random forest baseline | 0.532 (0.399 to 0.663) | 0.071 (0.043 to 0.116) | 0.250 (0.083 to 0.429) | 0.059 |
| **Chosen: calibrated LightGBM** | 0.539 (0.425 to 0.650) | 0.067 (0.044 to 0.107) | 0.167 (0.040 to 0.321) | 0.058 |

- **Reading, as defined beforehand: inconclusive.** The interval includes both chance (0.5) and the development result (0.631).
- **In practice, no skill was seen.** Inspecting the riskiest 20% of parts would have found 4 of the 24 failures. Choosing at random would find about 5.
- **The logistic regression baseline scored higher here.** It is not adopted. It failed the criteria in development, and choosing a model by its holdout result would make the holdout meaningless. Its interval also includes chance.

## What drives the scores

SHAP values say how much each signal moved a part's score. They describe the model, not the cause of a failure, and they explain a model that showed no skill on the holdout.

The model was refitted on 10 training folds to see which signals keep mattering:

| Signal | Among the 10 most important | Median rank | Linked to failure within periods in exploration? |
|---|---|---|---|
| S060 | 10 of 10 | 1 | Yes |
| S001 | 10 of 10 | 4 | No |
| S206 | 9 of 10 | 6 | Yes |
| S248 | 8 of 10 | 8 | No: its link was to time |
| S022 | 6 of 10 | 10 | Yes |
| S461 | 5 of 10 | 8 | No |
| S034 | 5 of 10 | 13.5 | No |
| S153 | 5 of 10 | 17 | No |

- **Only S060 and S001 matter every time.** Across the folds, 31 different signals reach the top ten. A list of "top signals" from one fit would be largely luck.
- **S248 is a warning.** Exploration showed that its link to failure disappears within time periods, yet the model leans on it. Part of what the model learned is the calendar.
- Redundant signals were removed first, so a signal here may stand for others that move with it. S206 stands for S342 and S478.

`uv run python -m mqi.explain` scores every later part with a model fitted only on earlier ones, and stores each part's ten largest contributions.

## What this means

Skill appears when parts are shuffled and fades when the model has to predict the future. That pattern fits a process that keeps changing: 283 of 468 signals drift ([EDA_FINDINGS.md](EDA_FINDINGS.md)), and the failure rate fell by three quarters. The signals themselves tell the same story: those linked to failure in the earlier parts no longer are in the later ones ([ANALYTICS.md](ANALYTICS.md#harder-questions)). With 24 failures, bad luck cannot be ruled out either.

## Reproduce

The manifests are in [results/baselines](results/baselines). Each records the exact commit, library versions and data fingerprint.

```powershell
uv run python -m mqi.models --reproduce docs/results/baselines/random_forest.json
```

Candidates, calibration and holdout were produced by `mqi.models.selection`. Their records are in [results/selection](results/selection). The holdout stage refuses to run again.
