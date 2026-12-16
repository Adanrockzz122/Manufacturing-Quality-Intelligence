# Project specification

## Purpose

Production lines record hundreds of measurements per part, but failures are rare and the cause is seldom obvious. This application predicts which parts are likely to fail quality control, ranks them for inspection, and shows which measurements drove each prediction.

## Independence

This is an independent portfolio project. Aerospace precision manufacturing is the reference industry. [Rangsons Aerospace](https://www.rangsonsaerospace.com/) publicly describes work such as vacuum-brazed plate-fin heat exchangers, fuel-cooled oil coolers and cold plates, which is the kind of setting this tool is meant for. Rangsons has not commissioned, endorsed or supplied data to this project, and nobody should contribute its internal information.

The data is [SECOM](DATA_DICTIONARY.md): real semiconductor production data. The app says so plainly and never presents it as aerospace data.

## Users and their questions

| User | Question | Screen |
|---|---|---|
| Quality engineer | Which parts should I inspect first? | Inspection queue |
| Quality engineer | Why was this part flagged? | Part detail |
| Production manager | When did failures rise, and what changed? | Overview |
| Process engineer | Which signals separate failed parts from passed ones? | Signal explorer |
| Data scientist | Can I trust this model, and is it drifting? | Model |
| Operations lead | What might an inspection policy be worth? | Policy simulator |

## In scope

1. Failure prediction with honest, leakage-controlled evaluation.
2. Signal analytics: distributions for passed and failed parts, shifts over time, missingness.
3. A calibrated risk score and a ranked inspection queue.
4. SHAP explanations, global and per part.
5. Quality trends over time.
6. Model performance and drift monitoring, by replaying the time-ordered holdout.
7. A financial simulator driven entirely by assumptions the user enters.

## Out of scope

- Line and station analytics: SECOM does not record either.
- Defect type classification: the data holds only pass or fail.
- Material wastage tracking: the data has no material quantities.
- Root-cause claims: SHAP describes the model's behaviour, not physical causes.
- Live machine integration, multi-tenant accounts and automatic retraining.

## Wording rules

| Say | Do not say |
|---|---|
| "Signal S060" | "Temperature sensor", "Station 3" |
| "Failed quality control" | "Cracked", "leaking" |
| "Associated with higher risk" | "Caused the failure" |
| "Simulated saving, based on your assumptions" | "Saving" |
| "Semiconductor production data" | "Aerospace data" |

## Success criteria

- Every quoted metric can be reproduced from a run manifest with one command.
- The chosen model beats the no-skill baseline on PR-AUC and MCC, with intervals shown. A complex model is used only if it clearly beats logistic regression. If nothing does, the project reports that.
- A first-time user can go from Overview to an explained part in three clicks.
- The SECOM credit and licence appear in the README and the app.

No target score is set in advance. With 104 failures and a weak signal, modest scores are expected (see [DATA_DICTIONARY.md](DATA_DICTIONARY.md)).
