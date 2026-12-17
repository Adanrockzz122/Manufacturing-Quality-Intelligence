# Runbook

How to rebuild everything on one computer. Times are from an i5-12450HX laptop.

## Once

```powershell
uv sync --locked
```

```powershell
uv run python scripts/make_env.py
```

The second command creates `.env` with a random database password. Git ignores it.

## Database

Docker Desktop must be running. The database listens on `127.0.0.1:5433`, so other computers cannot reach it.

```powershell
docker compose --env-file .env -f deploy/compose.yaml up -d --wait
```

Stop it with the same command ending in `down`. The data stays in a Docker volume. Adding `--volumes` deletes it, including saved scenarios.

## Results

| Step | Command | Time |
|---|---|---|
| Download and validate SECOM | `uv run python -m mqi.data` | seconds |
| Fit and save the chosen model | see below | 2 minutes |
| Score and explain parts | `uv run python -m mqi.explain` | 1 minute |
| Build the analytics tables | `uv run python -m mqi.analytics build` | seconds |
| Create the tables and load | `uv run python -m mqi.db` | 20 seconds |

**The chosen model** was saved when the holdout was scored, and is not in Git. That command now refuses to run, because the holdout is used once. On a new computer there is no way yet to refit the model without it. Batch 16 needs a separate command for this.

Loading replaces all results in one transaction, and keeps saved scenarios. It refuses files that were made from different data.

## API

```powershell
uv run python -m mqi.api serve
```

It listens on `127.0.0.1:8000`, and its documentation is at <http://127.0.0.1:8000/api/docs>. **There is no login,** so it must not be exposed to other computers as it is.

After changing a route or a response, run `uv run python -m mqi.api openapi`. The interface's types will be generated from `docs/openapi.json`, and a test fails if it is out of date.

## Checks

| Scope | Command |
|---|---|
| Everything that needs no data or database | `uv run python scripts/check.py` |
| Facts about the real data | `uv run pytest -m secom` |
| Database and API, using a temporary database | `uv run pytest -m database` |

## Changing the schema

Edit `src/mqi/db/tables.py`, then:

```powershell
uv run alembic revision --autogenerate --rev-id 0002 -m "describe the change"
```

Read the generated file before using it. A test fails if the migrations and the tables differ.
