# Manufacturing Quality Intelligence Platform

Predicts which manufactured parts are likely to fail quality control, ranks them for inspection, and explains each prediction.

> **Status: planning complete, no application code yet.** See [progress](docs/PROGRESS.md).

## What it will do

- Score parts for failure risk, using models evaluated on a time-ordered holdout.
- Show failure patterns by production line and station.
- Explain predictions with SHAP.
- Rank parts for a limited inspection capacity.
- Simulate the financial effect of an inspection policy from assumptions you enter.

## Data

The primary dataset is [Bosch Production Line Performance](https://www.kaggle.com/competitions/bosch-production-line-performance). Its rules forbid redistribution, so this repository contains no Bosch data. Its features are anonymised: the project does not identify specific defects, processes or products. See the [data dictionary](docs/DATA_DICTIONARY.md).

## Documentation

| Document | Contents |
|---|---|
| [Specification](docs/PROJECT_SPEC.md) | Scope, users, success criteria |
| [Architecture](docs/ARCHITECTURE.md) | Stack and structure |
| [Design](docs/DESIGN.md) | Visual identity and interaction |
| [Roadmap](docs/IMPLEMENTATION_ROADMAP.md) | Batches 0 to 17 |
| [Decisions](docs/DECISIONS.md) | What was chosen and why |
| [Testing](docs/TESTING.md) | Test strategy |
| [Workflow](docs/WORKFLOW.md) | Git, Trail-Code and Claude Code |

## Check the repository

```powershell
python scripts/check_repo.py
```

## Independence

This is an independent portfolio project, informed by publicly available information about aerospace precision manufacturing. It is not affiliated with, commissioned by or endorsed by Bosch, Kaggle or Rangsons Aerospace.
