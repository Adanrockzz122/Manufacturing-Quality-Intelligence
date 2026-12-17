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
| Refit the published model | `uv run python -m mqi.models.refit` | 1 to 2 minutes |
| Score and explain parts | `uv run python -m mqi.explain` | 1 minute |
| Build the analytics tables | `uv run python -m mqi.analytics build` | seconds |
| Create the tables and load | `uv run python -m mqi.db` | 20 seconds |

`mqi.models.refit` rebuilds the published model from the committed holdout record, and copies the development results beside it. It uses development parts only, and never scores the holdout. The result gives identical scores to the original.

Loading replaces all results in one transaction, and keeps saved scenarios. It refuses files that were made from different data.

## API

```powershell
uv run python -m mqi.api serve
```

It listens on `127.0.0.1:8000`, and its documentation is at <http://127.0.0.1:8000/api/docs>. **There is no login,** so it must not be exposed to other computers as it is.

After changing a route or a response, run `uv run python -m mqi.api openapi`. Then run `pnpm api` in `frontend/` to regenerate the interface's client. Checks fail if either is out of date.

## Interface

Install [pnpm](https://pnpm.io/installation) 10.14 or later. It fetches the pinned pnpm and Node.js for this project only.

```powershell
pnpm --dir frontend install --frozen-lockfile
```

```powershell
pnpm --dir frontend dev
```

Open <http://127.0.0.1:5173>. Every screen needs the database and the API, except the design gallery at `/gallery`.

## Checks

| Scope | Command |
|---|---|
| Everything that needs no data or database | `uv run python scripts/check.py` |
| Interface: format, lint, types, component tests | `pnpm --dir frontend check` |
| Interface in a browser, with accessibility | `pnpm --dir frontend e2e` |
| Facts about the real data | `uv run pytest -m secom` |
| Database and API, using a temporary database | `uv run pytest -m database` |

Browser tests need Chromium once: `pnpm --dir frontend exec playwright install chromium`. Set `PLAYWRIGHT_BROWSERS_PATH` first to choose where it goes. They leave screenshots of the gallery in `frontend/test-results/`.

## Changing the schema

Edit `src/mqi/db/tables.py`, then:

```powershell
uv run alembic revision --autogenerate --rev-id 0002 -m "describe the change"
```

Read the generated file before using it. A test fails if the migrations and the tables differ.
