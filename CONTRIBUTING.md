# Working on this project

For anyone who changes this repository. The project is finished and published, so the first duty of a change is to leave what works working.

## What must not change without approval

Ask the owner first, and wait for a clear yes, before anything that would:

| Protected | What that means |
|---|---|
| **Features** | Removing, hiding or weakening any feature in [FEATURE_STATUS.md](docs/FEATURE_STATUS.md), or any of the 41 screens |
| **Scientific method** | Changing the protocol, criteria, splits, metrics or published results in [TESTING.md](docs/TESTING.md#model-evaluation), [MODEL_CARD.md](docs/MODEL_CARD.md) and `docs/results/` |
| **The final test** | Scoring the holdout again, or choosing anything by it. It was used once, and cannot be used twice |
| **Honest limits** | Removing the holdout result beside a risk score, the note that differences did not last, an interval, or a "Synthetic" or "Simulated" label |
| **Architecture** | Replacing a main part of the [stack](docs/ARCHITECTURE.md), the order of modules, or the database schema in a way that loses data |
| **The online demo** | Anything that would break it, move it, add a server, collect data about visitors, or cost money |
| **Publication** | A new release, a change to who can see the repository, or rewriting published history |
| **Data and backups** | Deleting data, results, models, Docker volumes or backups |

Fixes, tests, clearer words, and additions that leave all of this intact need no approval beyond passing the checks.

**If you are unsure, it needs approval.** Say what you want to change, why, and what it would affect.

## Facts to keep straight

- The data is from a semiconductor line. Never call it aerospace data, and keep its CC BY 4.0 credit visible.
- The signals are anonymous. Never give one a meaning, and never invent causes, defects, machines or costs.
- The model was not shown to work on later production. Never present it as a working predictor.
- Never quote a metric without its interval.
- Rangsons Aerospace is industry context only, with no involvement.
- Never commit data files, models, secrets or `.env`.
- Say plainly when something is not in the repository. Never fill a gap with a guess.

## Find your way

| You want to | Open |
|---|---|
| Understand the project in five minutes | [README.md](README.md), then [CASE_STUDY.md](docs/CASE_STUDY.md) |
| Write about it | [PORTFOLIO_BRIEF.md](docs/PORTFOLIO_BRIEF.md) |
| Know how it is built | [ARCHITECTURE.md](docs/ARCHITECTURE.md), [API.md](docs/API.md) |
| Know why it is built so | [DECISIONS.md](docs/DECISIONS.md) |
| Know the standing rules | [PROJECT_RULES.md](docs/PROJECT_RULES.md) |
| Run or rebuild anything | [RUNBOOK.md](docs/RUNBOOK.md) |
| Change the look | [DESIGN.md](docs/DESIGN.md) |
| Know what is going on now | The top of [PROGRESS.md](docs/PROGRESS.md) |

## Run it

Only to look: open the [online demo](https://adanrockzz122.github.io/Manufacturing-Quality-Intelligence/).

The finished product needs Docker and nothing else:

```powershell
docker compose -f deploy/product.yaml up --build --wait
```

Then open <http://localhost:8080>. To change code, set up the development version in [RUNBOOK.md](docs/RUNBOOK.md#development): uv for Python, pnpm for the interface, Docker for the database.

## Test it

| After changing | Run |
|---|---|
| Anything | `uv run python scripts/check.py` |
| Queries, tables or routes | `uv run pytest -m database`, with the database running |
| Anything about the data | `uv run pytest -m secom`, after `uv run python -m mqi.data` |
| The interface | `pnpm --dir frontend check`, then `pnpm --dir frontend e2e` |
| Anything the online demo uses | Let CI build it on the pull request. [HOSTING.md](docs/HOSTING.md#publishing) says how to do it here |

CI runs every one of these on each pull request. A test counts as passed only if it ran.

## Extend it safely

1. **Start from `main`** on a branch of your own, and read the part of the code you will change. [LESSONS.md](docs/LESSONS.md) holds what was learned about it.
2. **Put it where it belongs.** Calculations go in `analytics`, `plant` or `models`, and know nothing of the API. Routes go in `api`. A screen goes in `frontend/src/features`. The tools refuse an import in the wrong direction.
3. **Use what is there.** The interface has shared fields, buttons, dialogs, notices and tables in `frontend/src/ui`. The rules are in [PROJECT_RULES.md](docs/PROJECT_RULES.md#interface).
4. **A new method needs a check that could fail.** Show that it stays quiet on data without an effect and finds one that was planted, as the existing tests do. A study on SECOM needs its plan committed before it runs.
5. **After a change to a route,** run `uv run python -m mqi.api openapi`, then `pnpm --dir frontend api`.
6. **After a change to a table,** add a migration with the next number. Never edit an old one.
7. **If a usual view asks the API something new,** add the request to `usual_requests` in `src/mqi/demo/__main__.py`. Otherwise visitors of the demo wait for Python.
8. **Update the documents** that describe what you changed, and the status of the feature.
9. **Open a pull request.** Merge it only when every check passes, with a merge commit. Never weaken or skip a check to get there.
10. **Look at the public demo afterwards.** Each merge to `main` publishes it again, in about 15 minutes.

More about branches, commits and approvals is in [WORKFLOW.md](docs/WORKFLOW.md).

## If something breaks

- **The demo:** revert the pull request that broke it and merge the revert. The demo is then published from the last good state. A build that fails its tests is never published.
- **A published figure stops matching:** stop. `tests/test_claims.py` names the document and the stored result. Find out which is right before changing either.
- **The database:** the results can be rebuilt at any time ([RUNBOOK.md](docs/RUNBOOK.md#results)). What people wrote cannot, so never remove its volume.
