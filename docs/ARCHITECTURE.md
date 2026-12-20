# Architecture

How the product is put together, and why. The direction was approved on 2026-12-17. A change to it needs the owner's approval first: see [CONTRIBUTING.md](../CONTRIBUTING.md#what-must-not-change-without-approval).

## Shape

An offline pipeline trains and scores. A thin API serves the stored results to a web app.

```text
raw files -> Parquet -> validation -> features -> train / evaluate -> model artifact
                                                                        |
                                              score parts + SHAP <----+
                                                        |
                                                   PostgreSQL -> FastAPI -> React
```

There are three ways to run it, all from the same code:

| Where | Interface | API | Database |
|---|---|---|---|
| Development | Vite, port 5173 | uvicorn, port 8000 | PostgreSQL in Docker, port 5433 |
| Product, `deploy/product.yaml` | Served by the API, port 8080 | One container | PostgreSQL in a container, with no port outside Docker |
| [Online demo](HOSTING.md) | Plain files on GitHub Pages | Recorded answers, and the same Python in the visitor's browser | SQLite in the browser |

Parts are scored in batch because the dataset is historical. Precomputing predictions and explanations keeps the interface fast. What depends on the reader's own question is worked out on request, by the same functions: control charts, comparisons, alert rules, simulations, and `POST /api/score` for a new record. [API.md](API.md) lists every endpoint.

## Stack

| Area | Choice | Why | Not chosen |
|---|---|---|---|
| Language | Python 3.14, TypeScript 6 | Current and fully supported by our libraries | Python 3.11 (installed, too old) |
| Environment | uv, pnpm | Project-owned runtimes, one lockfile each | Poetry; npm (cannot supply Node.js itself) |
| Data | pandas, Parquet | The data fits easily in memory, and the ML libraries accept it directly | Polars, DuckDB (no size problem to solve) |
| Validation | Pandera | Schemas as code | Great Expectations (heavy) |
| Simple models | scikit-learn regularised logistic regression, random forest | Often hard to beat on small data | |
| Complex candidate | LightGBM, shallow | Handles missing values natively | XGBoost (duplicate), deep learning (far too little data) |
| Tuning | Small fixed grids inside the folds | A long search would fit noise | Optuna |
| Explanations | SHAP | Exact for linear and tree models | LIME |
| Run tracking | JSON manifest per run | Reviewable, no server | MLflow (revisit if runs get hard to compare) |
| API | FastAPI, Pydantic | Generates the OpenAPI contract | Django |
| Database | PostgreSQL 18, SQLAlchemy, Alembic | Filtering, sorting and paging for the queue | SQLite (used only in the online demo, where no server can run) |
| Frontend | React, Vite, TypeScript | | Next.js (no server rendering needed) |
| Data in UI | TanStack Query, Table and Router | Large tables; filters kept in the URL | Redux |
| Styling | Tailwind with our own tokens, Radix primitives | Accessible behaviour without a template's look | MUI, Ant Design |
| Charts | Apache ECharts | Dense strips, heatmaps and zooming | Recharts (slow on dense marks), visx (more to build) |
| Quality | Ruff, mypy, pytest, Vitest, Playwright | | |
| Delivery | Docker Compose, GitHub Actions | One command to run | Kubernetes, microservices, Celery |

Exact versions, with reasons and evidence, are in [TECHNOLOGY.md](TECHNOLOGY.md).

## Layout

```text
src/mqi/
  data/        ingestion, Parquet, schema contract, synthetic generator   Batch 2-3
  features/    feature definitions shared by training and serving          Batch 6
  models/      training, calibration, evaluation, manifests                Batch 5, 7
  explain/     SHAP                                                        Batch 8
  analytics/   signal statistics, trends, drift, queue, simulator          Batch 9
  plant/       other data, fleets, gauges, capability, experiments         Batch 23
  factory/     the virtual factory, the gym and sealed forecasts           Batch 25
  db/          tables, loader, claims ledger                               Batch 10
  api/         FastAPI routes and response models, limits, static files    Batch 11, 16
  demo/        the online demo: recorded answers, and Python in a browser  Batch 28
  start/       prepares everything on the first start                      Batch 16
tests/         mirrors src/mqi                                             Batch 1
frontend/      React app                                                   Batch 12
deploy/        Dockerfiles, Compose                                        Batch 10, 16
migrations/    database schema, step by step                               Batch 10
examples/      a detection method as a plug-in                             Batch 23
notebooks/     the first exploration                                       Batch 4
data/          local data, ignored by Git
artifacts/     models and manifests, ignored by Git
docs/  scripts/
```

Inside `frontend/src`:

```text
app/       shell, routes, theme
ui/        components with no knowledge of the data
strip/     signal strip
features/  one folder per screen, plus the wording and address rules they share
charts/    one theme, one option builder per chart
demo/      the online demo: recorded answers, and the Python worker
lib/       formats and addresses
gallery/   every component on synthetic data
api/client generated from docs/openapi.json, never edited
```

Dependencies run one way: each module may import only from those after it in this list: `demo`, `start`, `api`, `db`, `factory`, `plant`, `analytics`, `explain`, `models`, `features`, `data`, `config`. So the analysis never depends on the API or the database. import-linter enforces it, from `pyproject.toml`.

## Database outline

| Table | Holds |
|---|---|
| `part` | Each part's test time, result and period |
| `part_signal` | Its measured values. Missing ones have no row |
| `part_score` | Risk, rank, and which model scored it |
| `part_explanation` | Its ten largest contributions |
| `signal_stat`, `signal_period` | Each signal's difference in failed parts, drift, and spread and shift per period |
| `period`, `weekly_failure`, `drift_stat` | Failure rates and shifts through time |
| `model_run`, `model_health` | The model, its published results, and how its scores held up |
| `analysis`, `capacity` | Results that are read whole, such as events and families, and the capacity curves |
| `scenario`, `record`, `history` | What people write: assumptions, notes, cases, views and reports, with every change. Never cleared |
| `dataset` | Tables brought in or simulated, with their monitoring. Never cleared |
| `factory_run` | Runs of the virtual factory and rounds of the gym, with their hidden truth. Never cleared |
| `forecast`, `forecast_outcome` | Sealed forecasts. The database refuses to change them |
| `account`, `signed_in` | Only used with sign-in on |

The schema is in `src/mqi/db/tables.py`.

Risk is stored only for parts the scoring model was not trained on: each fold's later window, plus the holdout. Parts in the first training window have no score, and the interface says so.

## Constraints on this machine

- SECOM is a few megabytes, so memory, disk and GPU are not constraints. Hardware use is covered in [TECHNOLOGY.md](TECHNOLOGY.md#hardware).
- Docker Desktop already uses WSL2. Development itself runs natively on Windows; no separate Linux distribution is needed.

## Security

- Secrets come from environment variables. Only `.env.example` is committed.
- The API validates all input, uses parameterised queries, and limits page sizes, request sizes and how often it computes.
- Sign-in is optional and off by default (D-014, D-016). It listens on this computer only, and answers only to `localhost`, so that other web pages cannot reach it through a browser.
- Pages carry a content security policy: no inline scripts, nothing from other sites, no framing.
- The container runs without root, without extra rights, and with a read-only file system. The database has no port outside Docker.
- Model files are loaded only from our own `artifacts/`, with a checksum from the manifest, because pickled models can run code.
