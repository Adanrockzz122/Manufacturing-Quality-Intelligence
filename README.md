# Manufacturing Quality Intelligence Platform

Shows how a production process changes over time, which signals shifted, and how far each finding can be trusted.

**[Open the online demo](https://adanrockzz122.github.io/Manufacturing-Quality-Intelligence/)**. Nothing to install: it runs in your browser.

![The overview: failure rate by period, how many signals shifted, and the dates that stand out](docs/images/overview.png)

## In short

- **Problem:** a production line measures 590 signals on every part. Few parts fail, and the line keeps changing.
- **Approach:** rules fixed in advance, time treated as a rival explanation, and the latest parts sealed for one final test.
- **Finding:** predicting failures did not hold up. The chosen model beat chance in development, then reached a ROC-AUC of 0.539 (0.425 to 0.650) on later production, where 0.5 is chance.
- **Result:** the product monitors the process instead, which the evidence does support. Between 147 and 264 signals shift in every period, where scattered stretches of production would give about 17 to 31. Risk scores remain as a marked experiment, always beside that result.

This is an independent portfolio project. It is not affiliated with, commissioned by or endorsed by the SECOM authors, UCI or Rangsons Aerospace.

Read the [case study](docs/CASE_STUDY.md), or follow the [five-minute demo](docs/DEMO.md).

## What it does

| Screen | Question it answers |
|---|---|
| Overview | When did failures rise, and what changed? |
| Signals | Which signals shifted, which differed in failed parts, and did that last? |
| Inspection queue and part detail (experimental) | How would the model rank these parts, and why? |
| Model (experimental) | Can this model be trusted? |
| Policy simulator (experimental) | What must an inspection policy achieve to pay off, given costs you enter, and which guess decides it? |

Since version 1.0.0, the screens are grouped in the rail. Each feature's status is in [FEATURE_STATUS.md](docs/FEATURE_STATUS.md).

| Group | Screens |
|---|---|
| Monitoring | Overview, changes and events, signals, drift map, whole process, parts, data quality, process landscape, Ask (answers with a source for every number) |
| Workbench | Control charts, comparing stretches and parts, a time machine, alert rules |
| Records | Notes, cases, saved views and reports, each with an unalterable history |
| Evidence | The claims ledger, challenging a claim, how much data a question needs, a fault lab, causal readiness, validation dossiers |
| Plant | Other data from a CSV file, a fleet of lines, experiment planning, gauge studies, capability, measuring less, detection methods |
| Practice (Synthetic) | A virtual factory with known causes, a quality gym, guided experiments, sealed forecasts |
| Experimental | The inspection queue with rank ranges and declined parts, the model, the policy simulator, a score sandbox, refitting |

Simulated lines and the virtual factory are labelled Synthetic everywhere, and money figures Simulated. Neither resembles a real plant.

![One signal, part by part through time, with failed parts and the dates it changed marked](docs/images/signals.png)

## Data

[SECOM](https://archive.ics.uci.edu/dataset/179/secom): 1,567 parts from a semiconductor production line, 104 of which failed testing. The measurements are anonymised, so the project does not identify specific defects, machines or products. It is not aerospace data. See the [data dictionary](docs/DATA_DICTIONARY.md).

> McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Documentation

| Document | Contents |
|---|---|
| [Case study](docs/CASE_STUDY.md) | The problem, the approach, what was found, what went wrong |
| [Demo](docs/DEMO.md) | Five minutes, step by step |
| [Specification](docs/PROJECT_SPEC.md) | Scope, users, success criteria |
| [Architecture](docs/ARCHITECTURE.md) | Stack and structure |
| [Design](docs/DESIGN.md) | Visual identity and interaction |
| [Roadmap](docs/IMPLEMENTATION_ROADMAP.md) | What was planned, batch by batch |
| [Decisions](docs/DECISIONS.md) | What was chosen and why |
| [Testing](docs/TESTING.md) | Test strategy and model evaluation |
| [Analytics](docs/ANALYTICS.md) | What the data shows about signals, shifts and failures |
| [Model card](docs/MODEL_CARD.md) | Results, with their uncertainty and limits |
| [Technology](docs/TECHNOLOGY.md) | Versions, compatibility and upgrade policy |
| [Hosting](docs/HOSTING.md) | How the online demo works without a server, and its limits |
| [Runbook](docs/RUNBOOK.md) | Rebuild the results and run the database |
| [Workflow](docs/WORKFLOW.md) | Git, Trail-Code and Claude Code |

## Run it

With [Docker](https://docs.docker.com/get-started/get-docker/) installed:

```powershell
docker compose -f deploy/product.yaml up --build --wait
```

Then open <http://localhost:8080>. The first start takes about three to ten minutes, depending on your connection: it downloads SECOM, rebuilds the published model and loads the database. Nothing is reachable from other computers. The [runbook](docs/RUNBOOK.md) covers stopping it, removing it, and starting without the download.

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
