# Architecture

Status: proposed, awaiting approval. Nothing below is built yet.

## Shape

An offline pipeline trains and scores. A thin API serves the stored results to a web app.

```text
raw CSV -> Parquet -> validation -> features -> train / evaluate -> model artifact
                                                                        |
                                              score holdout + SHAP <----+
                                                        |
                                                   PostgreSQL -> FastAPI -> React
```

Parts are scored in batch because the dataset is historical. Precomputing predictions and explanations keeps the interface fast and the API simple. A single `POST /score` endpoint shows that the same feature code also works on a new record.

## Stack

| Area | Choice | Why | Not chosen |
|---|---|---|---|
| Language | Python 3.12, TypeScript | Required by current ML libraries; typed UI | Python 3.11 (installed, too old) |
| Environment | uv, npm | One lockfile each | pip-tools, Poetry |
| Data | Polars, Parquet | Streams files larger than this machine's 16 GB of RAM | pandas (memory); DuckDB (a second engine; revisit only if Polars struggles) |
| Validation | Pandera | Schemas as code, supports Polars | Great Expectations (heavy) |
| Baselines | scikit-learn logistic regression, random forest | Honest reference points | |
| Main model | LightGBM | Handles missing values natively, quick on CPU | |
| Challenger | XGBoost | Independent check; can use the RTX 3050 | Deep learning (sparse tables, little gain) |
| Tuning | Optuna, small budget | Reproducible search | |
| Explanations | SHAP TreeExplainer | Exact for tree models | LIME |
| Run tracking | JSON manifest per run | Reviewable, no server | MLflow (revisit if runs get hard to compare) |
| API | FastAPI, Pydantic | Generates the OpenAPI contract | Django |
| Database | PostgreSQL 17, SQLAlchemy, Alembic | Filtering, sorting and paging for the queue | SQLite |
| Frontend | React, Vite, TypeScript | | Next.js (no server rendering needed) |
| Data in UI | TanStack Query, Table and Router | Large tables; filters kept in the URL | Redux |
| Styling | Tailwind with our own tokens, Radix primitives | Accessible behaviour without a template's look | MUI, Ant Design |
| Charts | Apache ECharts | Canvas speed, heatmaps, zooming | Recharts (slow on dense data), visx (more to build) |
| Quality | Ruff, mypy, pytest, Vitest, Playwright | | |
| Delivery | Docker Compose, GitHub Actions | One command to run | Kubernetes, microservices, Celery |

Exact versions are fixed by the lockfiles created in Batch 1 and Batch 12.

## Layout

Directories appear in the batch that first needs them.

```text
src/mqi/
  data/        ingestion, Parquet, schema contract, synthetic generator   Batch 2-3
  features/    feature definitions shared by training and serving          Batch 6
  models/      training, calibration, evaluation, manifests                Batch 5, 7
  explain/     SHAP                                                        Batch 8
  analytics/   station statistics, trends, drift, queue, simulator         Batch 9
  db/          tables, migrations, loader                                  Batch 10
  api/         FastAPI routes and response models                          Batch 11
tests/         mirrors src/mqi                                             Batch 1
frontend/      React app                                                   Batch 12
deploy/        Dockerfiles, Compose                                        Batch 10, 16
data/          local data, ignored by Git
artifacts/     models and manifests, ignored by Git
docs/  scripts/
```

Dependencies run one way: `api -> db, analytics, features, models`. The `data`, `features`, `models`, `explain` and `analytics` modules never import `api` or `db`.

## Database outline

| Table | Holds |
|---|---|
| `model_run` | Manifest summary, metrics, active flag, data source (`bosch` or `synthetic`) |
| `part_score` | Part, relative time, calibrated risk, rank, actual result |
| `part_explanation` | Top contributions per scored part |
| `station_stat` | Volume, failures, rate and interval, per station and period |
| `drift_stat` | Drift per feature group and period |
| `scenario` | Saved simulator assumptions |

Only the holdout is loaded, not the full feature matrix.

## Constraints on this machine

- About 1.18 million rows by 968 numeric columns is roughly 4.6 GB as float32, with about 5 GB of RAM free during the audit. Process by column group, train on selected features, and close other applications for heavy runs.
- 93 GB of disk is free. Raw, extracted and Parquet data should need about 25 GB.
- Docker Desktop already uses WSL2. Development itself runs natively on Windows; no separate Linux distribution is needed.

## Security

- Secrets come from environment variables. Only `.env.example` is committed.
- The API validates all input, uses parameterised queries and limits page sizes.
- Model files are loaded only from our own `artifacts/`, with a checksum from the manifest, because pickled models can run code.
