# Technology policy and versions

## Policy

This is a standing owner requirement. It applies to every batch.

1. Use the best appropriate, actively maintained, **stable** technology available when the work is done.
2. What is already installed on the computer never limits the project. Never downgrade a library to suit it.
3. Runtimes and packages belong to the project: uv for Python, pnpm for Node.js. Avoid global installs.
4. Look up current releases before choosing a version. Do not rely on memory.
5. No prereleases. Do not take the newest version blindly either: the whole set must resolve **and run** together.
6. If something conflicts, look for the strongest supported alternative before giving up a feature. Record the result here.
7. Pin exact versions through committed lockfiles. CI installs from them without changes.
8. "Verified" means installed, imported, built and tested. Resolving is not enough.
9. Use hardware where it measurably helps. Everything must also run on a CPU. Never weaken the model or architecture just to save resources.

### At the start of a batch that adds or updates dependencies

1. Check current stable releases, support dates and known security issues.
2. Resolve the full set for Windows and Linux, then install, import, build and test it.
3. Update the table below and the lockfile in the same commit.

## Selected versions

Checked on 2026-12-17 against PyPI, npm, nodejs.org and endoflife.date. Batches 1 and 12 checked again before installing.

### Runtimes

| Item | Selected | Latest stable | Why |
|---|---|---|---|
| Python | **3.14.11** | 3.15.3 | 14 months of fixes behind it, and regular bug fixes until October 2027. 3.15 is ten weeks old and gives us identical library versions, so waiting costs nothing |
| uv | 0.13.16 | 0.13.16 | Current |
| Node.js | **26.15.0 LTS** | 26.15.0 LTS | The active LTS line, supported to April 2029. The installed 24.14.1 is in maintenance and behind on patches |
| pnpm | 12.29.0 | 12.29.0 | Can pin and download Node.js for one project |
| PostgreSQL | **18.7**, pinned by image digest | 19.0 | 19.0 is a first release, one month old, and we need nothing new in it. 18 is supported to November 2030 |

### Python libraries

All were the latest stable release when locked. `uv.lock` is the authority for exact versions.

| Purpose | Versions |
|---|---|
| Data | NumPy 2.5.5, pandas 3.1.2, PyArrow 26.0.1, SciPy 1.18.1, Pandera 0.36.0 |
| Machine learning | scikit-learn 1.10.0, LightGBM 4.7.0, SHAP 0.54.1, joblib 1.6.0 (parallel runs), imbalanced-learn 0.14.2 (resampling) |
| API and database | FastAPI 0.168.1, Pydantic 2.14.4, Uvicorn 0.58.0, SQLAlchemy 2.1.10, Alembic 1.20.1, psycopg 3.3.10 |
| Quality | Ruff 0.17.7, mypy 2.5.0, pytest 9.2.0 |
| Analysis (development only) | matplotlib 3.11.2, ipykernel 7.4.0, nbconvert 7.18.0 |

### Frontend libraries

| Purpose | Versions |
|---|---|
| Core | React 19.3.1, Vite 8.4.4, **TypeScript 6.0.3** (latest is 7.0.2) |
| Interface | Tailwind CSS 4.3.5, **Radix UI 1.8.4** (latest is 1.9.0), ECharts 6.1.0, IBM Plex from Fontsource 5.3 |
| Data | TanStack Query 5.108.7, Table 9.3.1, Router 1.171.0, `@hey-api/openapi-ts` 0.99.0 |
| Quality | ESLint 10.17.0, typescript-eslint 8.76.0, Prettier 3.10.3, Vitest 5.1.2, Testing Library 16.3.3, Playwright 1.66.0, axe 4.14.1 |

`frontend/pnpm-lock.yaml` is the authority for exact versions.

### Online demo only

[Pyodide](https://pyodide.org/) **314.0.8**, the latest stable release on 2026-12-20, with Python 3.14.2. It brings its own builds of the libraries, some older than the product's: scikit-learn 1.8.0, LightGBM 4.6.0, pandas 3.0.2, numpy 2.4.6, FastAPI 0.136.1. They are never used by the product. Every build of the demo compares its answers with the real ones ([HOSTING.md](HOSTING.md)).

## Evidence so far

| Check | Result |
|---|---|
| Python set resolves from prebuilt packages, on Windows and Linux | Pass on 3.12, 3.13, 3.14 and 3.15, with the same main library versions |
| Frontend set resolves with TypeScript 6 and ESLint | Pass |
| API client generated and type-checked with TypeScript 6.0.3 | Pass |
| API client generated with TypeScript 7.0.2 | **Fail:** the generator crashes |
| Python packages installed and imported on 3.14.11, Windows | Pass |
| LightGBM model trained, saved, reloaded and explained by SHAP | Pass |
| Same checks in a fresh clone, from the lockfile alone | Pass |
| Same checks on Linux, in CI | Pass |
| pnpm supplies Node.js 26.15.0 to this project on Windows, beside the system's 24.14.1 | Pass |
| Full frontend: build, 35 component tests, 17 browser tests | Pass on Windows |
| Known vulnerabilities in the frontend packages (`pnpm audit`) | None, after the overrides below |
| The model rebuilt in the Linux container matches the one built on Windows | Pass: thousands of API values equal to 14 digits |
| Known vulnerabilities in the product image (Grype) | None of high severity can be fixed. See below |

The resolution and TypeScript checks ran in a temporary folder.

## Compatibility notes

- **Starlette's test client now needs `httpx2`.** Its name resembles a lookalike package, so it was checked first: the Pydantic organisation publishes it, httpx's author is credited, and both Starlette and FastAPI list it.
- **TypeScript 7.** typescript-eslint supports versions below 6.1. `openapi-typescript`, our first choice of generator, stops at 5. `@hey-api/openapi-ts` says it accepts 7 but fails on it. We use 6.0.3 with that generator. Checked again in Batch 12: the generator and typescript-eslint have no newer release, so nothing has changed.
- **`@hey-api/openapi-ts` is below version 1.0**, so it is pinned exactly and its output is committed and reviewed.
- **FastAPI, Uvicorn, SHAP, Pandera and Ruff are also below 1.0.** They are mature, but minor updates can break things, so they are upgraded deliberately.
- **Radix UI 1.9.0** was eleven hours old when Batch 12 began. pnpm waits a day before accepting a release, because hijacked packages are usually caught quickly. By default it quietly exempted this one, so strict mode is now on and it refuses instead. Upgrade when convenient.
- **Seven known vulnerabilities, one critical,** came with `@hey-api/openapi-ts` through old copies of `cross-spawn`, `js-yaml` and `semver`. It is a build tool that only reads our own file, and none of it reaches users. Overrides in `frontend/pnpm-workspace.yaml` use the fixed versions.
- **TanStack packages offer instructions for AI agents** at install. They were declined: they are not needed, and they could change with any update.
- **`eslint-plugin-jsx-a11y`** does not support ESLint 10. axe checks the rendered pages instead.
- **TanStack Table 9** replaced its version 8 interface. Most examples online are for version 8.
- **The product image** still lists issues in Debian packages that Debian has not fixed, two of them critical, in Perl. Nothing in the product runs Perl. CI fails as soon as a fix exists for anything of high severity. Five medium issues in Python itself are fixed only in 3.16.
- **LightGBM** has no CUDA support on Windows. Its OpenCL GPU mode would need checking, and possibly a source build.
- **Python 3.15** can replace 3.14 once it has had a few more releases. Nothing found so far blocks it.

## Python environment

| Concern | Approach |
|---|---|
| Interpreter | `.python-version` pins 3.14.11. uv downloads it for this user, beside the system's 3.11, which stays untouched |
| Isolation | `.venv/` inside the project, and `python-preference = "only-managed"` so the system Python can never be picked up |
| Reproducibility | `uv.lock` covers Windows and Linux. CI uses `uv sync --locked` |
| VS Code | `.vscode/settings.json` points to `.venv/Scripts/python.exe` |
| Claude Code | Runs Python only through `uv run`, as set in `CLAUDE.md` |
| Claude Code guard | `.claude/settings.json` blocks `pip install`, so packages can only arrive through uv |
| Proof | A test fails if the running interpreter is not the project's pinned version |

`scripts/check_repo.py` uses only the standard library, so it also runs before the environment exists.

On Windows, run `uv python install` from a normal terminal, not from inside a packaged desktop app. Such an app can keep new AppData folders to itself, and VS Code would then not find the interpreter.

Node.js works the same way: `devEngines.runtime` in `frontend/package.json` pins the version, and pnpm downloads it for the project. `packageManager` pins pnpm itself. npm refuses to run in that folder.

## Hardware

i5-12450HX (12 threads), RTX 3050 with 6 GB, 16 GB RAM.

| Work | Runs on | Reason |
|---|---|---|
| Logistic regression, random forest, LightGBM | CPU, all cores | LightGBM's own documentation says small datasets are inefficient on a GPU, and SECOM has 1,567 rows |
| Repeated validation, bootstrap, permutation tests | CPU, in parallel | Many small independent jobs |
| TabPFN (optional, Batch 7) | GPU | A neural model built for small tables, and the one candidate that could really use the GPU |

TabPFN code is Apache 2.0, but its newer model weights are non-commercial and require an account. Only the version 2 weights (Apache 2.0 with attribution) would suit this project. It would be an optional dependency, used for comparison, and needs the owner's approval.
