# Architecture

Status: direction approved on 2026-12-17. The toolchain, `config.py`, `data`, `features`, the first part of `analytics`, and the evaluation and baselines in `models` exist so far.

## Shape

An offline pipeline trains and scores. A thin API serves the stored results to a web app.

```text
raw files -> Parquet -> validation -> features -> train / evaluate -> model artifact
                                                                        |
                                              score parts + SHAP <----+
                                                        |
                                                   PostgreSQL -> FastAPI -> React
```

Parts are scored in batch because the dataset is historical. Precomputing predictions and explanations keeps the interface fast and the API simple. A single `POST /score` endpoint shows that the same feature code also works on a new record.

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
| Database | PostgreSQL 18, SQLAlchemy, Alembic | Filtering, sorting and paging for the queue | SQLite |
| Frontend | React, Vite, TypeScript | | Next.js (no server rendering needed) |
| Data in UI | TanStack Query, Table and Router | Large tables; filters kept in the URL | Redux |
| Styling | Tailwind with our own tokens, Radix primitives | Accessible behaviour without a template's look | MUI, Ant Design |
| Charts | Apache ECharts | Dense strips, heatmaps and zooming | Recharts (slow on dense marks), visx (more to build) |
| Quality | Ruff, mypy, pytest, Vitest, Playwright | | |
| Delivery | Docker Compose, GitHub Actions | One command to run | Kubernetes, microservices, Celery |

Exact versions, with reasons and evidence, are in [TECHNOLOGY.md](TECHNOLOGY.md).

## Layout

Directories appear in the batch that first needs them.

```text
src/mqi/
  data/        ingestion, Parquet, schema contract, synthetic generator   Batch 2-3
  features/    feature definitions shared by training and serving          Batch 6
  models/      training, calibration, evaluation, manifests                Batch 5, 7
  explain/     SHAP                                                        Batch 8
  analytics/   signal statistics, trends, drift, queue, simulator          Batch 9
  db/          tables, migrations, loader                                  Batch 10
  api/         FastAPI routes and response models                          Batch 11
tests/         mirrors src/mqi                                             Batch 1
frontend/      React app                                                   Batch 12
deploy/        Dockerfiles, Compose                                        Batch 10, 16
data/          local data, ignored by Git
artifacts/     models and manifests, ignored by Git
docs/  scripts/
```

Dependencies run one way: `api -> db, analytics, features, models`. The `data`, `features`, `models`, `explain` and `analytics` modules never import `api` or `db`. The order is enforced by import-linter in `pyproject.toml`: `api`, `db`, `analytics`, `explain`, `models`, `features`, `data`, `config`, each importing only from those after it.

## Database outline

| Table | Holds |
|---|---|
| `model_run` | Manifest summary, metrics, active flag |
| `part_score` | Part, test time, calibrated risk, rank, actual result, which fold scored it |
| `part_signal` | Each part's measured values, for the part and signal screens |
| `part_explanation` | Top contributions per scored part |
| `signal_stat` | Distribution, missing rate and pass/fail difference, per signal and period |
| `drift_stat` | Drift per feature group and period |
| `scenario` | Saved simulator assumptions |

Risk is stored only for parts the scoring model was not trained on: each fold's later window, plus the holdout. Parts in the first training window have no score, and the interface says so.

## Constraints on this machine

- SECOM is a few megabytes, so memory, disk and GPU are not constraints. Hardware use is covered in [TECHNOLOGY.md](TECHNOLOGY.md#hardware).
- Docker Desktop already uses WSL2. Development itself runs natively on Windows; no separate Linux distribution is needed.

## Security

- Secrets come from environment variables. Only `.env.example` is committed.
- The API validates all input, uses parameterised queries and limits page sizes.
- Model files are loaded only from our own `artifacts/`, with a checksum from the manifest, because pickled models can run code.
