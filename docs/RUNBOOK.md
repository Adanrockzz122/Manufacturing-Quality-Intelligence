# Runbook

Times are from an i5-12450HX laptop. To look without installing anything, open the [online demo](https://adanrockzz122.github.io/Manufacturing-Quality-Intelligence/).

## Run the product

Docker is the only requirement.

```powershell
docker compose -f deploy/product.yaml up --build --wait
```

Then open <http://localhost:8080>. The first start downloads the images, libraries and SECOM, rebuilds the published model and loads the database. That took about ten minutes on a slow connection, and three on a fresh GitHub machine. Later starts take seconds.

| To | Run |
|---|---|
| Follow the first start | Open the address: it shows each step. The log has more: `docker compose -f deploy/product.yaml logs -f setup` |
| Stop it, keeping everything | `docker compose -f deploy/product.yaml down` |
| Use another port | Set `MQI_PORT` first |
| Remove it with its data and saved scenarios | `docker compose -f deploy/product.yaml down --volumes` |

**If UCI cannot be reached,** the first start stops and says so. Download `secom.zip` another way from the [SECOM page](https://archive.ics.uci.edu/dataset/179/secom), save it in `deploy/local/`, and start again. A file with the wrong checksum is refused.

**Nobody is asked to sign in,** so it answers only to `localhost`, on this computer. Do not expose it as it is.

It shares nothing with the development setup below, and both can run at once.

## Development

The rest of this page rebuilds everything step by step, for changing the code.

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

The checks of the monitoring claims take 10 to 20 minutes, so their published record is used. To run them again: `uv run python -m mqi.analytics robustness`.

Loading replaces all results in one transaction, and keeps saved scenarios. It refuses files that were made from different data.

## API

```powershell
uv run python -m mqi.api serve
```

It listens on `127.0.0.1:8000`, and the interface describes it at `/reference`, without loading anything from elsewhere. Scoring and simulating are limited to 240 requests a minute together.

After changing a route or a response, run `uv run python -m mqi.api openapi`. It also writes [API.md](API.md). Then run `pnpm api` in `frontend/` to regenerate the interface's client. Checks fail if any of them is out of date.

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
| The finished product, with the real data | Start it, set `MQI_URL` to `http://localhost:8080`, then `pnpm --dir frontend e2e` |
| Facts about the real data | `uv run pytest -m secom` |
| Database and API, using a temporary database | `uv run pytest -m database` |
| The online demo | [HOSTING.md](HOSTING.md#publishing) |

Browser tests need three browsers once: `pnpm --dir frontend exec playwright install chromium firefox webkit`. Add `--project chromium` to the test command for a quicker run. Set `PLAYWRIGHT_BROWSERS_PATH` first to choose where it goes. They leave screenshots of the gallery in `frontend/test-results/`.

## Releasing

Set the same version in `pyproject.toml` and `frontend/package.json`, merge, then push a tag such as `v1.0.0`. GitHub runs every check and drafts a release. Publishing it is the owner's decision.

## Other data

Under Plant, Other data takes a CSV file with one row for each part. It is copied into the database, never sent anywhere, and can be deleted there. A live table takes parts as they are made:

```powershell
uv run python -m mqi.start.feed --table NUMBER --every 0.5
```

That plays SECOM into the table, faster than it was made. With `--folder PATH` it sends each new CSV file that appears in a folder instead.

## Sign-in

Off by default, because the product answers on one computer only. To try it, set `MQI_SIGN_IN` to `true` for the API and make an account. The password is typed, not given on the command line:

```powershell
uv run python -m mqi.api account --name NAME --role approver
```

| Role | May |
|---|---|
| viewer | Look at everything, and ask the product to work things out |
| engineer | Also write notes, cases, saved views and reports |
| approver | Also accept a stretch as normal, and close or reopen a case |

It does not make the product safe to expose to a network: there is no encryption, and no connection to a company's own sign-in.

## Changing the schema

Edit `src/mqi/db/tables.py`, then give the next free number in `migrations/versions/`, such as `0008`:

```powershell
uv run alembic revision --autogenerate --rev-id 0008 -m "describe the change"
```

Read the generated file before using it. A test fails if the migrations and the tables differ.
