# Manufacturing Quality Intelligence Platform

Shows how a production process drifts over time, which process signals moved with it, and how strongly each finding is supported.

> **Status: data pipeline, analysis, model selection, database and API are complete. So are all six screens, and one command starts everything.** The project also set out to predict failures. Its chosen model showed modest skill in validation and **none on the final holdout**, so risk scores are kept only as a marked experiment. See the [model card](docs/MODEL_CARD.md) and [progress](docs/PROGRESS.md).

## What it will do

**Monitoring**

- Show how the failure rate moved, with its uncertainty.
- Show which process signals shifted in each period, and by how much.
- Show which signals differ between passed and failed parts once timing is accounted for.

**Experimental**

- Score and rank parts for failure risk, beside the model's real result on later production.
- Explain each score with SHAP.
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

## Run it

With [Docker](https://docs.docker.com/get-started/get-docker/) installed:

```powershell
docker compose -f deploy/product.yaml up --build --wait
```

Then open <http://localhost:8080>. The first start takes about ten minutes: it downloads SECOM, rebuilds the published model and loads the database. Nothing is reachable from other computers. The [runbook](docs/RUNBOOK.md) covers stopping it, removing it, and starting without the download.

## Develop it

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

See the interface, using pnpm 10.14 or later:

```powershell
pnpm --dir frontend install --frozen-lockfile
```

```powershell
pnpm --dir frontend dev
```

Then open <http://127.0.0.1:5173>. The design gallery works alone. The other screens need the results and the API, as the [runbook](docs/RUNBOOK.md) explains.

Download and prepare the dataset:

```powershell
uv run python -m mqi.data
```

## Licence

The code in this repository is under the [MIT Licence](LICENSE). It does not cover the SECOM dataset, which stays under CC BY 4.0 and belongs to its authors. Credit is given under [Data](#data).

## Independence

This is an independent portfolio project, informed by publicly available information about aerospace precision manufacturing. It is not affiliated with, commissioned by or endorsed by the SECOM authors, UCI or Rangsons Aerospace.
