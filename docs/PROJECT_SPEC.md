# Project specification

## Purpose

Production lines record thousands of measurements per part, but failures are rare and the cause is seldom obvious. This application predicts which parts are likely to fail quality control, ranks them for inspection, and shows which measurements drove each prediction.

## Independence

This is an independent portfolio project. Aerospace precision manufacturing is the reference industry. [Rangsons Aerospace](https://www.rangsonsaerospace.com/) publicly describes work such as vacuum-brazed plate-fin heat exchangers, fuel-cooled oil coolers and cold plates, which is the kind of setting this tool is meant for. Rangsons has not commissioned, endorsed or supplied data to this project, and nobody should contribute its internal information.

## Users and their questions

| User | Question | Screen |
|---|---|---|
| Quality engineer | Which parts should I inspect first? | Inspection queue |
| Quality engineer | Why was this part flagged? | Part detail |
| Production manager | Where and when are failures concentrated? | Overview, Line explorer |
| Data scientist | Can I trust this model, and is it drifting? | Model |
| Operations lead | What might an inspection policy be worth? | Policy simulator |

## In scope

1. Failure prediction (`Response` = 1) with honest, leakage-controlled evaluation.
2. Line and station analytics: throughput, failure rate with confidence intervals, missingness.
3. A calibrated risk score and a ranked inspection queue.
4. SHAP explanations, global and per part.
5. Quality trends over the dataset's relative time axis.
6. Model performance and drift monitoring, by replaying the time-ordered holdout.
7. A financial simulator driven entirely by assumptions the user enters.

## Out of scope

- Defect type classification: the data holds only pass or fail.
- Material wastage tracking: the data has no material quantities.
- Root-cause claims: SHAP describes the model's behaviour, not physical causes.
- Live machine integration, multi-tenant accounts and automatic retraining.

## Wording rules

| Say | Do not say |
|---|---|
| "Line 3, station 32" | "Brazing station" |
| "Failed quality control" | "Cracked", "leaking" |
| "Associated with higher risk" | "Caused the failure" |
| "Simulated saving, based on your assumptions" | "Saving" |
| "Relative week 12" | A calendar date |

## Success criteria

- Every quoted metric can be reproduced from a run manifest with one command.
- The final model beats logistic regression and a station-failure-rate baseline on PR-AUC and MCC, with bootstrap intervals shown. If it does not, the project reports that.
- A first-time user can go from Overview to an explained part in three clicks.
- The public demo contains no Bosch data.

No target score is set in advance. Failures are rare and the signal is weak, so published single-model scores are modest (see [DATA_DICTIONARY.md](DATA_DICTIONARY.md)).
