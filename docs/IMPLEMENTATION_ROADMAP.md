# Implementation roadmap

Batches run in order, one at a time, each after the owner approves it. A batch that grows beyond its scope is split, not stretched.

| Stage | Batches | Outcome |
|---|---|---|
| Foundation | 0-1 | Every change is checked automatically |
| Data | 2-4 | Data is trusted and understood |
| Machine learning | 5-8 | An honest, explained model |
| Decisions and services | 9-11 | Results are queryable through an API |
| Product | 12-15 | Six complete screens |
| Delivery | 16-17 | Runs anywhere, documented |

**Go or no-go after Batch 7.** If the model does not clearly beat the baselines, stop and agree how to reposition the product before building the interface.

**Every batch also requires:** all checks passing, the diff reviewed, `PROGRESS.md` updated, and no unapproved scope. These are not repeated below.

## Batch 0: Environment and repository setup

- **Objective:** Prepare a professional workspace, with no application code.
- **Functionality:** Environment audit, local Git repository, documentation, Trail wiring, this roadmap.
- **Implementation:** Standard-library hygiene check; CI workflow that runs it.
- **Files:** `docs/`, `scripts/check_repo.py`, `.github/workflows/ci.yml`, `.claude/`, `.trail/`, `CLAUDE.md`, `README.md`.
- **Dependencies:** Git, Python, Node.js (all present).
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** `python scripts/check_repo.py`, including checks that it catches bad input.
- **Acceptance:** Documents complete; nothing sensitive tracked; Trail responds to queries.
- **Commits:** `chore: establish repository foundations` · `docs: add specification, architecture and roadmap` · `chore: wire Trail to this repository`
- **Risks:** CI is unproven until the first push.
- **Done when:** The owner has reviewed Batch 0 and answered the open decisions.

## Batch 1: Toolchain and quality gates

- **Objective:** Make every later change automatically checked.
- **Functionality:** Reproducible Python environment; lint, type and test commands; pre-commit hooks; CI for Python.
- **Implementation:** uv with Python 3.12 and a committed lockfile; Ruff, mypy (strict on `src/mqi`), pytest with coverage; settings read from the environment; an import-boundary test for the rules in ARCHITECTURE.md.
- **Files:** `pyproject.toml`, `uv.lock`, `.python-version`, `.pre-commit-config.yaml`, `.env.example`, `src/mqi/__init__.py`, `src/mqi/config.py`, `tests/`.
- **Dependencies:** Owner approval to install uv (per user, no administrator rights) and to create the GitHub repository.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** Config loading; import boundaries; a deliberately failing lint, type and test each caught.
- **Acceptance:** A fresh clone passes with `uv sync` and one check command; CI is green on GitHub.
- **Commits:** `build: add uv project and lockfile` · `ci: add lint, type and test jobs`
- **Risks:** Compiled packages failing on Windows: confirm LightGBM, XGBoost and SHAP import here, before anything depends on them.
- **Done when:** CI is green on a real pull request, and the key libraries import on this machine.

## Batch 2: Data acquisition and synthetic data

- **Objective:** Get trustworthy local data, plus a publishable stand-in.
- **Functionality:** Download, verify and convert the Bosch files; generate Bosch-shaped synthetic data.
- **Implementation:** Kaggle CLI using the owner's own token; checksums; Polars streaming CSV to typed Parquet, partitioned by line; a seeded synthetic generator with a small planted signal.
- **Files:** `src/mqi/data/{acquire,convert,synthetic,columns}.py`, `data/` subdirectories, updated `docs/DATA_DICTIONARY.md`.
- **Dependencies:** Batch 1; decision D-003; the owner signs in to Kaggle and accepts the rules personally.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** Column-name parser; conversion round trip; generator is deterministic and matches the contract; memory ceiling on a large synthetic file.
- **Acceptance:** Row counts match between CSV and Parquet; conversion peaks under 8 GB; measured counts replace the reported ones.
- **Commits:** `feat: add column naming contract` · `feat: add synthetic data generator` · `feat: ingest Bosch files to Parquet`
- **Risks:** Licence (D-003). Memory: convert in column groups. Wide-CSV streaming: fall back to DuckDB for this step if Polars fails.
- **Done when:** Both datasets load through the same interface, and `git status` shows no data.

## Batch 3: Data validation

- **Objective:** Detect bad data before it reaches a model.
- **Functionality:** Schema, range, uniqueness and cross-file checks, with a readable report.
- **Implementation:** Pandera schemas; checks that `Id` aligns across files, dates map to features, and `Response` is binary; severities of error and warning; duplicate and constant-column detection.
- **Files:** `src/mqi/data/{schema,validate}.py`, `docs/DATA_DICTIONARY.md`.
- **Dependencies:** Batch 2.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** One corrupted synthetic file per rule, each caught with the right message.
- **Acceptance:** Bosch data passes, or each exception is documented; a run ends with a non-zero exit code on error.
- **Commits:** `feat: establish project data validation` · `docs: record measured dataset profile`
- **Risks:** Over-strict rules on anonymised data: use warnings where the meaning is unknown.
- **Done when:** The report is produced for both datasets. Trail's usefulness is reviewed (D-005).

## Batch 4: Exploratory data analysis

- **Objective:** Learn what the data can and cannot support.
- **Functionality:** Failure rate over time, by line and station; missingness; route patterns; duplicate parts; time-unit evidence.
- **Implementation:** Reusable analysis functions called by short notebooks; Wilson intervals on rates; multiple-comparison caution across 51 stations.
- **Files:** `src/mqi/analytics/stations.py`, `notebooks/`, `docs/EDA_FINDINGS.md`.
- **Dependencies:** Batch 3; matplotlib, JupyterLab.
- **Database:** None.
- **API:** None.
- **Frontend:** None; the findings shape the Overview and Line explorer.
- **Tests:** Statistics checked against hand-calculated synthetic cases; notebooks run top to bottom.
- **Acceptance:** Each finding states its evidence, uncertainty and effect on modelling. Notebook outputs contain no row-level data.
- **Commits:** `feat: add station failure statistics` · `docs: record exploratory findings`
- **Risks:** Reading patterns into small stations: show counts and intervals. Looking at the holdout: explore the training period only.
- **Done when:** The findings document is reviewed, and the split date for Batch 5 is justified.

## Batch 5: Evaluation protocol and baselines

- **Objective:** Fix how models are judged before building a good one.
- **Functionality:** Time-ordered split; metrics; three baselines; run manifests.
- **Implementation:** Expanding-window folds plus an untouched final holdout; MCC, PR-AUC, recall and precision at an inspection budget, Brier score; block bootstrap intervals; baselines are the prior, historical station failure rate, and logistic regression; random forest on a subsample.
- **Files:** `src/mqi/models/{split,metrics,baselines,manifest,train}.py`, `docs/MODEL_CARD.md`.
- **Dependencies:** Batch 4; scikit-learn.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** All four leakage tests in TESTING.md; metrics checked against known values; same seed gives the same result.
- **Acceptance:** One command reproduces each baseline from its manifest; shuffled labels score at chance.
- **Commits:** `feat: add time-ordered splits and metrics` · `feat: add baseline classification models`
- **Risks:** Failure rate shifting over time: report per fold. Parts with no timestamps: define and document their handling.
- **Done when:** The baseline table is in the model card, and the holdout has not been scored.

## Batch 6: Feature engineering

- **Objective:** Turn sparse measurements into useful, legitimate signals.
- **Functionality:** Route, timing, missingness and summary features; encoded categoricals; documented exclusions.
- **Implementation:** Polars expressions, one definition used for training and serving; per-station presence, time in line, gaps between stations, per-line aggregates, hashed categoricals; selection inside folds.
- **Files:** `src/mqi/features/`, `docs/FEATURES.md`.
- **Dependencies:** Batch 5.
- **Database:** None.
- **API:** None.
- **Frontend:** None; names feed the explanation screens.
- **Tests:** Single part equals batch; no forbidden inputs; null handling; a bounded-memory run.
- **Acceptance:** Ablation table shows each group's contribution across folds; groups that add nothing are removed.
- **Commits:** `feat: implement quality feature engineering` · `feat: add fold-safe feature selection`
- **Risks:** Leakage through time windows: use only information available before the part finishes. Memory: select before joining.
- **Done when:** The feature table builds from one command, and the ablation is recorded.

## Batch 7: Advanced models and imbalance

- **Objective:** Build the strongest honest model.
- **Functionality:** LightGBM and XGBoost; imbalance comparison; tuning; calibration; threshold policy; final selection.
- **Implementation:** Compare class weights, negative undersampling and no adjustment (SMOTE is excluded: interpolating sparse routes creates impossible parts); Optuna with a fixed budget; calibration on a separate time slice; thresholds set by inspection capacity.
- **Files:** `src/mqi/models/{boosting,imbalance,tune,calibrate,registry}.py`, `docs/MODEL_CARD.md`.
- **Dependencies:** Batch 6; LightGBM, XGBoost, Optuna.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** Save and load gives identical predictions; calibration improves the Brier score on synthetic data; checksum rejected when altered.
- **Acceptance:** The holdout is scored once; results have intervals and are compared with every baseline, whatever the outcome.
- **Commits:** `feat: add gradient boosting models` · `feat: compare imbalance strategies` · `feat: calibrate risk scores`
- **Risks:** Overfitting through tuning: limit trials and keep the holdout closed. Weak signal: report it plainly.
- **Done when:** One model is registered with a manifest and a completed model card.

## Batch 8: SHAP explainability

- **Objective:** Show why the model flags a part.
- **Functionality:** Global importance, per-part contributions, station-level roll-ups, stability check.
- **Implementation:** TreeExplainer on the uncalibrated booster output; contributions summed by station; explain the flagged parts and a fixed background sample, not every row.
- **Files:** `src/mqi/explain/`, `docs/MODEL_CARD.md`.
- **Dependencies:** Batch 7; SHAP.
- **Database:** None.
- **API:** None.
- **Frontend:** Defines the contribution data the Part detail screen uses.
- **Tests:** Contributions plus base value equal the model output; planted synthetic signals rank first; results repeat.
- **Acceptance:** Top features are stable across folds, or the instability is reported.
- **Commits:** `feat: implement SHAP explainability`
- **Risks:** Users reading SHAP as cause: fixed wording and a caveat. Correlated features share credit: show station totals. Scores are explained in log-odds, not probability: label it.
- **Done when:** Explanations export for every queued part.

## Batch 9: Quality analytics, prioritisation and simulation

- **Objective:** Turn predictions into decisions.
- **Functionality:** Trends, unusual stations, inspection queue, drift monitoring and the financial simulator.
- **Implementation:** Pure functions over Parquet; queue ranked by calibrated risk with expected catches at each capacity; population stability index and rolling metrics over the replayed holdout; simulator with user-entered unit cost, inspection cost and escape cost, and a sensitivity range.
- **Files:** `src/mqi/analytics/{trends,queue,drift,simulate}.py`.
- **Dependencies:** Batch 8.
- **Database:** None.
- **API:** None.
- **Frontend:** Defines what the Overview, queue, Model and simulator screens show.
- **Tests:** Simulator arithmetic by hand-worked cases; zero and extreme inputs; injected drift is detected and stable data is not.
- **Acceptance:** No default currency amount is presented as real; every simulator result carries `simulated: true` and its assumptions.
- **Commits:** `feat: add quality trends and drift statistics` · `feat: add inspection queue` · `feat: add simulated cost model`
- **Risks:** Invented costs: defaults are round placeholders that the user must confirm. Delayed labels: say that live monitoring would lag.
- **Done when:** Every number the interface needs can be produced from the command line.

## Batch 10: Database and loading

- **Objective:** Store results so they can be queried quickly.
- **Functionality:** Schema, migrations, repeatable loader, local PostgreSQL.
- **Implementation:** SQLAlchemy models; Alembic migrations; bulk load with COPY in one transaction; indexes matched to the queue's filters.
- **Files:** `src/mqi/db/`, `migrations/`, `deploy/compose.yaml`.
- **Dependencies:** Batch 9; Docker Desktop running.
- **Database:** Creates `model_run`, `part_score`, `part_explanation`, `station_stat`, `drift_stat`, `scenario`.
- **API:** None.
- **Frontend:** None.
- **Tests:** Migrate up and down on real PostgreSQL in CI; loading twice does not duplicate; a failed load leaves nothing behind.
- **Acceptance:** The holdout loads in under five minutes; the main queue query takes under 100 ms locally.
- **Commits:** `feat: add database schema and migrations` · `feat: add results loader`
- **Risks:** Docker's memory use alongside training: do not run both at once.
- **Done when:** One command starts the database and loads either dataset.

## Batch 11: Quality analytics API

- **Objective:** Give the interface a stable, documented contract.
- **Functionality:** Read endpoints for every screen, one scoring endpoint, simulator endpoint.
- **Implementation:** FastAPI with typed responses; cursor paging; one error format; every response names its data source; health checks; structured logs.
- **Files:** `src/mqi/api/`, `docs/openapi.json`.
- **Dependencies:** Batch 10.
- **Database:** Read only, except `scenario`.
- **API:** `GET /overview`, `/stations`, `/stations/{id}`, `/parts`, `/parts/{id}`, `/model`, `/drift`; `POST /score`, `/simulate`, `/scenarios`.
- **Frontend:** Generates the TypeScript client types.
- **Tests:** Contract, validation, paging, not-found and error cases; `/score` matches the stored batch score.
- **Acceptance:** 95th percentile under 300 ms locally on the full holdout; the committed OpenAPI file matches the code.
- **Commits:** `feat: build quality analytics API` · `feat: add scoring and simulation endpoints`
- **Risks:** Serving drifting from training: the matching test above. No login: document it as a local or demo deployment only.
- **Done when:** The API runs against both datasets with complete documentation.

## Batch 12: Design system and application shell

- **Objective:** Establish the visual identity before any screen.
- **Functionality:** Tokens, typography, light and dark themes, navigation, tables, filters, chart theme, line strip, all states.
- **Implementation:** Vite, React and TypeScript; Tailwind tokens from DESIGN.md; Radix primitives; one ECharts theme; generated API client; a component gallery page.
- **Files:** `frontend/`, `.claude/rules/frontend.md`, updated `docs/DESIGN.md`.
- **Dependencies:** Batch 11; Node.js 24 (present).
- **Database:** None.
- **API:** None, beyond fixes found while generating the client.
- **Frontend:** App shell, component gallery, line strip.
- **Tests:** Component logic and states; axe on the gallery; keyboard checks; screenshots at three widths in both themes.
- **Acceptance:** The owner approves the look from the running gallery; no serious accessibility violations.
- **Commits:** `feat: add design tokens and app shell` · `feat: add data table and filters` · `feat: add line strip and chart theme`
- **Risks:** Polishing without end: one review round, then refine in real screens. TypeScript 7 tool support: pin an earlier version if a tool lags.
- **Done when:** The owner has approved the visual direction.

## Batch 13: Overview and Line explorer

- **Objective:** Answer where and when failures concentrate.
- **Functionality:** Two complete screens with linked filters.
- **Implementation:** URL-held filters; trend with intervals; station comparison with counts; strip selection drives the page.
- **Files:** `frontend/src/features/{overview,lines}/`, `frontend/e2e/`.
- **Dependencies:** Batch 12.
- **Database:** Indexes only, if measured as needed.
- **API:** Small additions only if a screen proves a gap.
- **Frontend:** Overview, Line explorer.
- **Tests:** Playwright journey from Overview to a station; empty, error and loading states; axe.
- **Acceptance:** A shared URL restores the same view; small samples are visibly marked.
- **Commits:** `feat: implement production overview` · `feat: implement line explorer`
- **Risks:** Misleading rates at low volume: always show counts and intervals.
- **Done when:** Both screens work with both datasets at desktop, tablet and phone widths.

## Batch 14: Inspection queue and Part detail

- **Objective:** Support the main job: choosing what to inspect, and why.
- **Functionality:** Ranked queue with capacity control; explained part; export of the current list.
- **Implementation:** Virtualised table with server paging; contributions chart with a text equivalent; route shown on the line strip.
- **Files:** `frontend/src/features/{queue,part}/`.
- **Dependencies:** Batch 13.
- **Database:** None.
- **API:** Export endpoint, if approved during the batch.
- **Frontend:** Inspection queue, Part detail.
- **Tests:** Journey from queue to part and back with place kept; keyboard-only run; screen-reader names for the chart.
- **Acceptance:** Three clicks from Overview to an explained part; export is blocked or warned for Bosch data.
- **Commits:** `feat: implement inspection queue` · `feat: implement part explanation view`
- **Risks:** Export breaching the data rules: allow it for synthetic data only, unless the owner decides otherwise.
- **Done when:** A first-time user completes the task without help.

## Batch 15: Model and Policy simulator

- **Objective:** Let users judge the model and test an inspection policy.
- **Functionality:** Model performance, calibration and drift; simulator with saved scenarios.
- **Implementation:** Precision-recall and calibration charts; threshold explorer; simulator inputs with validation and a sensitivity view.
- **Files:** `frontend/src/features/{model,simulator}/`.
- **Dependencies:** Batch 14.
- **Database:** Uses `scenario`.
- **API:** None expected.
- **Frontend:** Model, Policy simulator.
- **Tests:** Simulator matches the Python results on shared cases; invalid input; journeys for both screens.
- **Acceptance:** The Simulated label is always visible, including in print and screenshots; limitations appear beside the metrics.
- **Commits:** `feat: implement model performance view` · `feat: implement policy simulator`
- **Risks:** Simulated figures quoted as real: keep the label inside the result itself.
- **Done when:** All six screens are complete.

## Batch 16: Integration, deployment and delivery

- **Objective:** Run the whole product with one command.
- **Functionality:** End-to-end hardening; production containers; release pipeline; optional public demo.
- **Implementation:** Multi-stage images running as a non-root user; Compose with health checks; synthetic data seeded by default; image build and scan in CI; tagged releases.
- **Files:** `deploy/`, `.github/workflows/release.yml`, `docs/RUNBOOK.md`.
- **Dependencies:** Batch 15; a hosting decision if a public demo is wanted.
- **Database:** Migrations run on start.
- **API:** Security headers, rate limit on `/score`.
- **Frontend:** Performance budget and bundle splitting.
- **Tests:** Full Playwright suite against the containers; start from empty; restart keeps data; dependency audit.
- **Acceptance:** A clean machine with Docker reaches a working demo in under ten minutes; no Bosch data in any image.
- **Commits:** `build: add production images` · `ci: add container build and scan` · `test: run end-to-end suite in CI`
- **Risks:** Bosch data baked into an image: build from synthetic data only, and test for it. Hosting cost: decide before deploying.
- **Done when:** The documented start command works from a fresh clone.

## Batch 17: Documentation, demo and portfolio

- **Objective:** Present the work clearly and honestly.
- **Functionality:** Finished README, case study, model card, guided demo, screenshots.
- **Implementation:** Every number traced to a manifest; a five-minute demo script on synthetic data; limitations given their own section.
- **Files:** `README.md`, `docs/CASE_STUDY.md`, `docs/DEMO.md`, `docs/images/`.
- **Dependencies:** Batch 16.
- **Database:** None.
- **API:** None.
- **Frontend:** Copy and polish fixes only.
- **Tests:** Links; every command in the README run on a fresh clone; claims checked against manifests.
- **Acceptance:** A reader grasps the problem, approach, result and limits in two minutes; the independence statement is prominent.
- **Commits:** `docs: add case study and demo guide` · `chore: release v1.0.0`
- **Risks:** Overclaiming: review each statement against PROJECT_SPEC.md.
- **Done when:** v1.0.0 is tagged and the owner has approved publication.
