# Manufacturing Quality Intelligence Platform

Predicts which manufactured parts are likely to fail quality control, ranks them for inspection, and explains each prediction.

> **Status: data pipeline, analysis, model selection, database and API are complete. No interface yet.** The chosen model showed modest skill in validation and **none on the final holdout**, so it should not be read as a working failure predictor. See the [model card](docs/MODEL_CARD.md) and [progress](docs/PROGRESS.md).

## What it will do

- Score parts for failure risk, using models evaluated on later production than they were trained on.
- Show which process signals differ between passed and failed parts, and how they shift over time.
- Explain predictions with SHAP.
- Rank parts for a limited inspection capacity.
- Simulate the financial effect of an inspection policy from assumptions you enter.

## Data

[SECOM](https://archive.ics.uci.edu/dataset/179/secom): 1,567 parts from a semiconductor production line, 104 of which failed testing. The measurements are anonymised, so the project does not identify specific defects, machines or products. It is not aerospace data. See the [data dictionary](docs/DATA_DICTIONARY.md).

> McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Documentation

| Document | Contents |
|---|---|
| [Specification](docs/PROJECT_SPEC.md) | Scope, users, success criteria |
| [Architecture](docs/ARCHITECTURE.md) | Stack and structure |
| [Design](docs/DESIGN.md) | Visual identity and interaction |
| [Roadmap](docs/IMPLEMENTATION_ROADMAP.md) | Batches 0 to 17 |
| [Decisions](docs/DECISIONS.md) | What was chosen and why |
| [Testing](docs/TESTING.md) | Test strategy and model evaluation |
| [Analytics](docs/ANALYTICS.md) | What the data shows about signals, shifts and failures |
| [Model card](docs/MODEL_CARD.md) | Results, with their uncertainty and limits |
| [Technology](docs/TECHNOLOGY.md) | Versions, compatibility and upgrade policy |
| [Runbook](docs/RUNBOOK.md) | Rebuild the results and run the database |
| [Workflow](docs/WORKFLOW.md) | Git, Trail-Code and Claude Code |

## Set up

Install [uv](https://docs.astral.sh/uv/getting-started/installation/) 0.13.16 or a later 0.13 release. It downloads the right Python for this project and leaves any other Python alone.

```powershell
uv sync --locked
```

```powershell
uv run pre-commit install
```

Run every check:

```powershell
uv run python scripts/check.py
```

Download and prepare the dataset:

```powershell
uv run python -m mqi.data
```

## Licence

The code in this repository is under the [MIT Licence](LICENSE). It does not cover the SECOM dataset, which stays under CC BY 4.0 and belongs to its authors. Credit is given under [Data](#data).

## Independence

This is an independent portfolio project, informed by publicly available information about aerospace precision manufacturing. It is not affiliated with, commissioned by or endorsed by the SECOM authors, UCI or Rangsons Aerospace.
