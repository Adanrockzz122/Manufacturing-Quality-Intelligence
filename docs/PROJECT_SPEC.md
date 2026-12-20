# Project specification

## Purpose

Production lines record hundreds of measurements per part, but failures are rare and the cause is seldom obvious. This application monitors the process: when failure rates moved, which measurements shifted, and which of them differed between passed and failed parts.

It also scores parts for failure risk. The model showed no skill on later production, so scores are labelled experimental and always appear beside that result. See [D-013](DECISIONS.md).

## Independence

This is an independent portfolio project. Aerospace precision manufacturing is the reference industry. [Rangsons Aerospace](https://www.rangsonsaerospace.com/) publicly describes work such as vacuum-brazed plate-fin heat exchangers, fuel-cooled oil coolers and cold plates, which is the kind of setting this tool is meant for. Rangsons has not commissioned, endorsed or supplied data to this project, and nobody should contribute its internal information.

The data is [SECOM](DATA_DICTIONARY.md): real semiconductor production data. The app says so plainly and never presents it as aerospace data.

## Users and their questions

| User | Question | Screen |
|---|---|---|
| Production manager | When did failures rise, and what changed? | Overview |
| Process engineer | Which signals shifted, which differed in failed parts, and did that last? | Signal explorer |
| Quality engineer | How would the model rank these parts? (experimental) | Inspection queue |
| Quality engineer | Why did this part get its score? (experimental) | Part detail |
| Data scientist | Can I trust this model, and is it drifting? | Model |
| Operations lead | What would an inspection policy need to achieve to pay off? | Policy simulator |

The menu holds 41 screens in seven groups. The README lists them, and [FEATURE_STATUS.md](FEATURE_STATUS.md) says what each feature does and what is missing.

## In scope

1. Quality trends over time, with uncertainty.
2. Signal analytics: shifts over time, distributions for passed and failed parts, missingness.
3. Failure prediction with honest, leakage-controlled evaluation.
4. An experimental risk score and ranked inspection queue.
5. SHAP explanations, global and per part.
6. Model performance and drift monitoring, by replaying the time-ordered holdout.
7. A financial simulator driven entirely by assumptions the user enters.
8. Added after version 1.0.0 (D-016): dated changes, control charts, a claims ledger, records, other data from a file, and practice on simulated processes marked Synthetic.
9. A public demo without a server (D-017).

## Out of scope

- Line and station analytics: SECOM does not record either.
- Defect type classification: the data holds only pass or fail.
- Material wastage tracking: the data has no material quantities.
- Root-cause claims: SHAP describes the model's behaviour, not physical causes.
- Connections to real machines, accounts for several companies, and automatic retraining. A live table and optional sign-in exist as foundations only.

## Wording rules

| Say | Do not say |
|---|---|
| "Signal S060" | "Temperature sensor", "Station 3" |
| "Failed quality control" | "Cracked", "leaking" |
| "Associated with higher risk" | "Caused the failure" |
| "Simulated saving, based on your assumptions" | "Saving" |
| "Semiconductor production data" | "Aerospace data" |

## Success criteria

- Every quoted metric comes from a stored record that names the commit, the data and the library versions. [RUNBOOK.md](RUNBOOK.md#results) says how to run each again.
- The chosen model beats the no-skill baseline on PR-AUC and MCC, with intervals shown. A complex model is used only if it clearly beats logistic regression. If nothing does, the project reports that.
- A first-time user can go from Overview to the signals that shifted in a period in two clicks, and to an explained part in three.
- No screen shows a risk score without the holdout result beside it, or a difference in failed parts without saying whether it lasted.
- The SECOM credit and licence appear in the README and the app.

No target score is set in advance. With 104 failures and a weak signal, modest scores are expected (see [DATA_DICTIONARY.md](DATA_DICTIONARY.md)).
