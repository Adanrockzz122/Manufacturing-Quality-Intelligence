# Manufacturing Quality Intelligence Platform

Shows how a production process changes over time, which signals shifted, and how far each finding can be trusted.

**[Open the live demo](https://adanrockzz122.github.io/Manufacturing-Quality-Intelligence/)**. Nothing to install: it runs in your browser. | [Case study](docs/CASE_STUDY.md) | [Facts for a resume or portfolio](docs/PORTFOLIO_BRIEF.md)

[![CI](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/actions/workflows/ci.yml) [![Online demo](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/actions/workflows/demo.yml/badge.svg?branch=main)](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/actions/workflows/demo.yml)

![The overview: failure rate by period, how many signals shifted, and the dates that stand out](docs/images/overview.png)

## In short

- **Problem:** a production line measures 590 signals on every part. Few parts fail, and the line keeps changing.
- **Approach:** rules fixed in advance, time treated as a rival explanation, and the latest parts sealed for one final test.
- **Finding:** predicting failures did not hold up. The chosen model beat chance in development, then reached a ROC-AUC of 0.539 (0.425 to 0.650) on later production, where 0.5 is chance.
- **Result:** the product monitors the process instead, which the evidence does support. Between 147 and 264 signals shift in every period, where scattered stretches of production would give about 17 to 31. Risk scores remain as a marked experiment, always beside that result.

This is an independent portfolio project. It is not affiliated with, commissioned by or endorsed by the SECOM authors, UCI or Rangsons Aerospace.

### What it shows

| Area | In this project |
|---|---|
| Honest evaluation | Success defined before any result, one sealed final test, an interval on every metric, and a negative result reported as it is |
| Statistics for processes | Dated changes, control charts, drift, and limits that stay quiet on parts they have never seen |
| Full-stack engineering | Python 3.14, FastAPI and PostgreSQL 18; React 19 and TypeScript; 41 screens and [97 endpoints](docs/API.md) |
| Delivery | One Docker command, CI on two systems and three browsers, and a live demo that runs the same Python code in the visitor's browser, with no server |

## What it does

It answers five questions about a production line:

| Question | Screen |
|---|---|
| When did failures rise, and what changed? | Overview, Changes |
| Which signals shifted, which differed in failed parts, and did that last? | Signals |
| How far can each finding be believed? | Claims, Challenge a claim |
| How would the model rank these parts, and can it be trusted? (experimental) | Inspection queue, Model |
| What must an inspection policy achieve to pay off, given costs you enter? (experimental) | Policy simulator |

All 41 screens, by group. [FEATURE_STATUS.md](docs/FEATURE_STATUS.md) gives the status of each of the 75 features: 65 built, 6 that work on synthetic or user data only, and 4 foundations with what is missing named.

| Group | Screens |
|---|---|
| Monitoring | Overview, changes and events, signals, drift map, whole process, parts, data quality, process landscape, Ask (answers with a source for every number) |
| Workbench | Control charts, comparing stretches and parts, a time machine, alert rules |
| Records | Notes, cases, saved views and reports, each with an unalterable history |
| Evidence | The claims ledger, challenging a claim, how much data a question needs, a fault lab, common mistakes on random numbers, causal readiness, validation dossiers |
| Plant | Other data from a CSV file, a fleet of lines, experiment planning, gauge studies, capability, measuring less, detection methods |
| Practice (Synthetic) | A virtual factory with known causes, a quality gym, guided experiments, sealed forecasts |
| Experimental | The inspection queue with rank ranges and declined parts, the model, the policy simulator, a score sandbox, refitting |

Simulated lines and the virtual factory are labelled Synthetic everywhere, and money figures Simulated. Neither resembles a real plant.

![One signal, part by part through time, with failed parts and the dates it changed marked](docs/images/signals.png)

## Data

[SECOM](https://archive.ics.uci.edu/dataset/179/secom): 1,567 parts from a semiconductor production line, 104 of which failed testing. The measurements are anonymised, so the project does not identify specific defects, machines or products. It is not aerospace data. See the [data dictionary](docs/DATA_DICTIONARY.md).

> McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Limits

- The model was not shown to work on later production, and is not for real inspection decisions.
- The signals are anonymous. Nothing here says what caused a failure, or what to adjust on a machine.
- One line, three months, 2008. Nothing transfers to another process without new data.
- The final test has been used, so no new model can be confirmed on this data.
- The product runs on one computer, or in a visitor's browser. It is not built to be exposed to a network.

The [case study](docs/CASE_STUDY.md#limits) and the [model card](docs/MODEL_CARD.md) say more.

## Documentation

| Start here | Contents |
|---|---|
| [Case study](docs/CASE_STUDY.md) | The problem, the approach, what was found, what went wrong |
| [Demo](docs/DEMO.md) | Five minutes, step by step |
| [Portfolio brief](docs/PORTFOLIO_BRIEF.md) | Checked facts, skills and wording for a resume or portfolio |
| [Contributing](CONTRIBUTING.md) | What must not change without approval, and how to run, test and extend the project |

| How it works | Contents |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Stack and structure |
| [API](docs/API.md) | Every endpoint, in one page |
| [Hosting](docs/HOSTING.md) | How the online demo works without a server, and its limits |
| [Design](docs/DESIGN.md) | Visual identity and interaction |
| [Technology](docs/TECHNOLOGY.md) | Versions, compatibility and upgrade policy |
| [Runbook](docs/RUNBOOK.md) | Set up, rebuild the results, run everything |

| The science | Contents |
|---|---|
| [Data dictionary](docs/DATA_DICTIONARY.md) | The dataset, its quality, its limits and its credit |
| [Exploration](docs/EDA_FINDINGS.md) | What the earliest parts showed, before any model |
| [Testing](docs/TESTING.md) | Test strategy, and how models were judged |
| [Feature preparation](docs/FEATURES.md) | Which steps before the model earned their place |
| [Model card](docs/MODEL_CARD.md) | Results, with their uncertainty and limits |
| [Analytics](docs/ANALYTICS.md) | What the data shows about signals, shifts and failures |

| How it was built | Contents |
|---|---|
| [Specification](docs/PROJECT_SPEC.md) | Scope, users, success criteria |
| [Feature status](docs/FEATURE_STATUS.md) | Every feature, where it is and what is missing |
| [Decisions](docs/DECISIONS.md) | What was chosen and why |
| [Roadmap](docs/IMPLEMENTATION_ROADMAP.md), [progress](docs/PROGRESS.md) | What was planned and what happened, batch by batch |
| [Feature proposals](docs/FEATURE_DISCOVERY_AND_PRODUCT_EVOLUTION.md) | The study from which the 75 features came |
| [Project rules](docs/PROJECT_RULES.md), [workflow](docs/WORKFLOW.md) | Standing rules, Git and approvals |
| [Lessons](docs/LESSONS.md) | What building it taught, beyond what the code says |

## Run it

With [Docker](https://docs.docker.com/get-started/get-docker/) installed:

```powershell
docker compose -f deploy/product.yaml up --build --wait
```

Then open <http://localhost:8080>. The first start takes about three to ten minutes, depending on your connection: it downloads SECOM, rebuilds the published model and loads the database. Nothing is reachable from other computers. The [runbook](docs/RUNBOOK.md) covers stopping it, removing it, and starting without the download.

## Develop it

Read [CONTRIBUTING.md](CONTRIBUTING.md) first. It says what must stay as it is. Then install [uv](https://docs.astral.sh/uv/getting-started/installation/) 0.13.16 or a later 0.13 release. It downloads the right Python for this project and leaves any other Python alone.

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
