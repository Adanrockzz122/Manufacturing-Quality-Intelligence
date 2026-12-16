# Model card

Status: baselines only. No model has been chosen.

## Purpose and limits

The models rank parts from SECOM by their risk of failing in-house line testing. They are built on 1,567 parts from one semiconductor line in 2008. They are a demonstration of method, not a tool for real inspection decisions, and nothing here transfers to another process without new data.

## Data used

Development uses the earliest 75% of parts: 1,175 parts with 80 failures, up to 29 September 2008. The latest 392 parts, with 24 failures, are the holdout. **No model has been scored on the holdout.**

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

## Reading the results

- **There is learnable signal.** The random forest beats both shuffled signals and the time-only baseline.
- **It is modest.** Inspecting the riskiest 20% of parts would find about half of the failures. Choosing at random would find 20%, and knowing only the date about 39%.
- **The logistic regression shows no skill beyond timing,** although its ROC-AUC of 0.685 looks respectable. Judged by that number alone, it would have misled us.
- **Later production is unproven.** The random forest leans the right way, but every interval there includes chance.
- **Two models were tested for skill,** so the random forest's p-value is slightly less striking than it looks. Doubling it, to allow for that, leaves 0.01.

## Feasibility check

The rule was to stop if no baseline could be told apart from shuffled signals. The random forest can, so work continues to Batches 6 and 7.

## Reproduce

The manifests are in [results/baselines](results/baselines). Each records the exact commit, library versions and data fingerprint.

```powershell
uv run python -m mqi.models --reproduce docs/results/baselines/random_forest.json
```
