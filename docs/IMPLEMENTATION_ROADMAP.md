# Implementation roadmap

Batches run in order, one at a time, without pausing for approval between them. The exceptions are the approval boundaries in [WORKFLOW.md](WORKFLOW.md#autonomy) and the decision points below. A batch that grows beyond its scope is split, not stretched.

| Stage | Batches | Outcome |
|---|---|---|
| Foundation | 0-1 | Every change is checked automatically |
| Data | 2-4 | Data is trusted and understood |
| Machine learning | 5-8 | An honest, explained model |
| Decisions and services | 9-11 | Results are queryable through an API |
| Product | 12-15 | Six complete screens |
| Delivery | 16-17 | Runs anywhere, documented |

**Feasibility check after Batch 5, go or no-go after Batch 7.** The criteria are fixed in [TESTING.md](TESTING.md#decision-points). With 104 failures, the model may not clearly beat the baselines. If so, agree how to position the product, for example around signal monitoring, before building the interface.

**Outcome:** the model met the criteria narrowly, then showed no skill on the holdout. The owner chose to lead with process monitoring ([D-013](DECISIONS.md)). Batches 14 and 15 build the experimental screens, each with the holdout result on the page.

**Every batch also requires:** following [TECHNOLOGY.md](TECHNOLOGY.md) for any dependency, all checks passing, the diff reviewed, `PROGRESS.md` updated, and no unapproved scope. These are not repeated below.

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

- **Objective:** Make every later change reproducible and automatically checked.
- **Functionality:** Project-owned Python environment; lint, type and test commands; pre-commit hooks; editor setup; CI for Python.
- **Implementation:** Recheck releases against TECHNOLOGY.md; install uv for this user; uv-managed Python 3.14 with `only-managed`; committed lockfile; Ruff, mypy (strict on `src/mqi`), pytest with coverage; settings read from the environment; an import-boundary test for the rules in ARCHITECTURE.md.
- **Files:** `pyproject.toml`, `uv.lock`, `.python-version`, `.vscode/`, `scripts/check.py`, `.pre-commit-config.yaml`, `.env.example`, `LICENSE`, `src/mqi/__init__.py`, `src/mqi/config.py`, `tests/`, `docs/TECHNOLOGY.md`.
- **Dependencies:** Owner approval of this batch, and separately of the commit email rewrite and of publishing to GitHub.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** The interpreter is the project's own; every main library imports; a tiny model trains, saves, reloads and is explained by SHAP; import boundaries; a deliberately failing lint, type and test each caught.
- **Acceptance:** A fresh clone passes with `uv sync --locked` and one check command; VS Code and Claude Code use `.venv`; the system Python is unchanged; CI is green on Windows and Linux.
- **Commits:** `build: add uv project and lockfile` · `ci: add lint, type and test jobs`
- **Risks:** A set that resolves but does not run: the tiny-model test covers it. If a library fails on 3.14, try the alternatives in TECHNOLOGY.md before changing Python.
- **Done when:** CI is green on a real pull request, and TECHNOLOGY.md records the install results.

## Batch 2: Data acquisition

- **Objective:** Get SECOM onto the machine in a verified, typed form.
- **Functionality:** Download, checksum, parse and join the two source files; inspect the actual data and record the measured facts, including how failures are spread over time; generate a synthetic test fixture.
- **Implementation:** Direct download from UCI with a pinned checksum; explicit day-first or month-first decision based on evidence; positional join with row-count check; typed Parquet; seeded fixture with a planted signal.
- **Files:** `src/mqi/data/{acquire,convert,synthetic,columns}.py`, `docs/DATA_DICTIONARY.md`.
- **Dependencies:** Batch 1; owner approval for the 1.9 MB download.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** Parsing, including `NaN`; altered download rejected; mismatched row counts rejected; fixture is deterministic.
- **Acceptance:** One command rebuilds the Parquet file from nothing; every item under "To confirm" in the data dictionary is answered.
- **Commits:** `feat: add verified SECOM download` · `feat: convert source files to typed Parquet` · `test: add synthetic fixture`
- **Risks:** The files share no identifier: check that timestamps and counts are consistent with aligned rows. UCI unavailable: keep the checksum so any copy can be verified.
- **Done when:** Measured figures replace the reported ones, and `git status` shows no data files.

## Batch 3: Data validation

- **Objective:** Detect bad data before it reaches a model.
- **Functionality:** Schema, range, completeness and timestamp checks, with a readable report.
- **Implementation:** Pandera schemas; severities of error and warning; detection of constant, duplicate and mostly empty signals; the report lists them, and removal is decided in Batch 6.
- **Files:** `src/mqi/data/{schema,validate}.py`, `docs/DATA_DICTIONARY.md`.
- **Dependencies:** Batch 2.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** One corrupted fixture per rule, each caught with the right message.
- **Acceptance:** SECOM passes, or each exception is documented; a run ends with a non-zero exit code on error.
- **Commits:** `feat: establish project data validation` · `docs: record measured dataset profile`
- **Risks:** Over-strict rules on anonymised data: use warnings where the meaning is unknown.
- **Done when:** The report is produced and reviewed. Trail's usefulness is reviewed (D-005).

## Batch 4: Exploratory data analysis

- **Objective:** Learn what the data can and cannot support.
- **Functionality:** Failure rate over time; signal distributions and shifts; missingness patterns; correlated groups.
- **Implementation:** Reusable functions called by short notebooks; Wilson intervals on rates; false-discovery control across all signals; effect sizes beside p-values.
- **Files:** `src/mqi/analytics/signals.py`, `notebooks/`, `docs/EDA_FINDINGS.md`.
- **Dependencies:** Batch 3; matplotlib, ipykernel, nbconvert.
- **Database:** None.
- **API:** None.
- **Frontend:** None; the findings shape the Overview and Signal explorer.
- **Tests:** Statistics checked against hand-calculated cases; pure noise yields almost no discoveries; notebooks run top to bottom.
- **Acceptance:** Each finding states its evidence, uncertainty and effect on modelling.
- **Commits:** `feat: add signal statistics` · `docs: record exploratory findings`
- **Risks:** Finding patterns by chance among 590 signals: control false discoveries. Looking at the holdout: fix the split date from failure counts alone, then explore only the earlier period.
- **Done when:** The findings are reviewed, and the split date for Batch 5 is justified.

## Batch 5: Evaluation protocol and baselines

Complete. Results are in [MODEL_CARD.md](MODEL_CARD.md).

- **Objective:** Fix how models are judged before building a good one.
- **Functionality:** Repeated stratified and time-ordered splits; metrics with intervals; baselines; permutation test; run manifests; feasibility report.
- **Implementation:** The protocol in TESTING.md, run in parallel on the CPU. Splits are saved so every later model uses the same ones.
- **Files:** `src/mqi/models/{split,metrics,baselines,manifest,train}.py`, `docs/MODEL_CARD.md`.
- **Dependencies:** Batch 4; scikit-learn.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** All leakage tests in TESTING.md; metrics checked against known values; the same seed gives the same result.
- **Acceptance:** One command reproduces each baseline from its manifest; shuffled labels score at chance; every metric has an interval.
- **Commits:** `feat: add evaluation splits and metrics` · `feat: add baseline classification models`
- **Risks:** Too few failures in some time windows: set the number of windows from the failure counts. A baseline far better than UCI's published results suggests leakage: investigate before celebrating.
- **Done when:** The baseline table is in the model card, the holdout has not been scored, and the owner has seen the feasibility result.

## Batch 6: Feature engineering

- **Objective:** Reduce noisy signals to a small, stable set.
- **Functionality:** Removal of unusable signals; imputation; missingness indicators; scaling; selection; optional grouping of correlated signals.
- **Implementation:** scikit-learn pipeline steps fitted inside each fold and shared by training and serving; selection stability measured across resamples.
- **Files:** `src/mqi/features/`, `docs/FEATURES.md`.
- **Dependencies:** Batch 5.
- **Database:** None.
- **API:** None.
- **Frontend:** None; signal names feed the explanation screens.
- **Tests:** One part equals a batch; nothing is fitted on validation data; all-missing and constant signals handled.
- **Acceptance:** An ablation table shows whether each step helps beyond the uncertainty; steps that do not are removed.
- **Commits:** `feat: implement quality feature engineering` · `feat: add fold-safe feature selection`
- **Risks:** Selection leaking across folds: the noise test above catches it. Unstable selection: report how often each signal is chosen.
- **Done when:** The pipeline builds from one command, and the ablation is recorded.

## Batch 7: Advanced models and imbalance

- **Objective:** Choose the best model the evidence supports.
- **Functionality:** LightGBM candidate; optional TabPFN comparison on the GPU, if approved; imbalance comparison; small grids; calibration; threshold policy; final selection.
- **Implementation:** Shallow, strongly regularised trees; compare class weights, undersampling and no adjustment, with SMOTE tested only inside folds; nested validation; sigmoid calibration, because isotonic needs more failures; threshold set by inspection capacity; the simplest model within one standard error wins.
- **Files:** `src/mqi/models/{boosting,imbalance,calibrate,registry}.py`, `docs/MODEL_CARD.md`.
- **Dependencies:** Batch 6; LightGBM.
- **Database:** None.
- **API:** None.
- **Frontend:** None.
- **Tests:** Save and load gives identical predictions; an altered model file is rejected; resampling never touches validation folds.
- **Acceptance:** The holdout is scored once; results have intervals and are compared with every baseline, whatever the outcome.
- **Commits:** `feat: add gradient boosting candidate` · `feat: compare imbalance strategies` · `feat: calibrate risk scores`
- **Risks:** Differences between models smaller than the uncertainty are likely: say so and choose the simpler one. Calibration on few failures is rough: show the interval.
- **Done when:** One model is registered with a manifest and a completed model card, and the go or no-go decision is made.

## Batch 8: SHAP explainability

- **Objective:** Show why the model flags a part.
- **Functionality:** Global importance, per-part contributions, stability check.
- **Implementation:** The SHAP explainer that matches the chosen model, linear or tree; explains the model's raw score before calibration; correlated signals grouped where needed.
- **Files:** `src/mqi/explain/`, `docs/MODEL_CARD.md`.
- **Dependencies:** Batch 7; SHAP.
- **Database:** None.
- **API:** None.
- **Frontend:** Defines the contribution data the Part detail screen uses.
- **Tests:** Contributions plus base value equal the model output; planted signals rank first; results repeat.
- **Acceptance:** Top signals are compared across folds, and instability is reported.
- **Commits:** `feat: implement SHAP explainability`
- **Risks:** Users reading SHAP as cause: fixed wording and a caveat. Unstable rankings on small data: show how consistent each signal is. Raw scores are not probabilities: label them.
- **Done when:** Explanations export for every scored part.

## Batch 9: Quality analytics, prioritisation and simulation

- **Objective:** Turn predictions into decisions.
- **Functionality:** Trends, shifting signals, inspection queue, drift monitoring and the financial simulator.
- **Implementation:** Pure functions over Parquet; queue ranked by calibrated risk with expected catches at each capacity; population stability index and rolling metrics, replaying the timeline in order; simulator with user-entered unit cost, inspection cost and escape cost, and a sensitivity range.
- **Files:** `src/mqi/analytics/{trends,queue,drift,simulate}.py`.
- **Dependencies:** Batch 8.
- **Database:** None.
- **API:** None.
- **Frontend:** Defines what the Overview, queue, Model and simulator screens show.
- **Tests:** Simulator arithmetic by hand-worked cases; zero and extreme inputs; injected drift is detected and stable data is not.
- **Acceptance:** No default currency amount is presented as real; every simulator result carries `simulated: true` and its assumptions.
- **Commits:** `feat: add quality trends and drift statistics` · `feat: add inspection queue` · `feat: add simulated cost model`
- **Risks:** Few failures make simulated benefits uncertain: carry the interval through to the result. Invented costs: defaults are round placeholders that the user must confirm. Delayed labels: say that live monitoring would lag.
- **Done when:** Every number the interface needs can be produced from the command line.

## Batch 10: Database and loading

- **Objective:** Store results so they can be queried quickly.
- **Functionality:** Schema, migrations, repeatable loader, local PostgreSQL.
- **Implementation:** SQLAlchemy models; Alembic migrations; bulk load with COPY in one transaction; indexes matched to the queue's filters.
- **Files:** `src/mqi/db/`, `migrations/`, `deploy/compose.yaml`.
- **Dependencies:** Batch 9; Docker Desktop running.
- **Database:** Creates `model_run`, `part_score`, `part_signal`, `part_explanation`, `signal_stat`, `drift_stat`, `scenario`.
- **API:** None.
- **Frontend:** None.
- **Tests:** Migrate up and down on real PostgreSQL in CI; loading twice does not duplicate; a failed load leaves nothing behind.
- **Acceptance:** A full load takes under one minute; the main queue query takes under 100 ms locally.
- **Commits:** `feat: add database schema and migrations` · `feat: add results loader`
- **Risks:** Docker Desktop has not been tested on this machine: check it first.
- **Done when:** One command starts the database and loads SECOM.

## Batch 11: Quality analytics API

- **Objective:** Give the interface a stable, documented contract.
- **Functionality:** Read endpoints for every screen, one scoring endpoint, simulator endpoint.
- **Implementation:** FastAPI with typed responses; paging; one error format; health checks; structured logs.
- **Files:** `src/mqi/api/`, `docs/openapi.json`.
- **Dependencies:** Batch 10.
- **Database:** Read only, except `scenario`.
- **API:** `GET /overview`, `/signals`, `/signals/{id}`, `/parts`, `/parts/{id}`, `/model`, `/drift`; `POST /score`, `/simulate`, `/scenarios`.
- **Frontend:** Generates the TypeScript client types.
- **Tests:** Contract, validation, paging, not-found and error cases; `/score` matches the stored batch score.
- **Acceptance:** 95th percentile under 300 ms locally; the committed OpenAPI file matches the code.
- **Commits:** `feat: build quality analytics API` · `feat: add scoring and simulation endpoints`
- **Risks:** Serving drifting from training: the matching test above. No login: document it as a local or demo deployment only.
- **Done when:** The API runs against SECOM with complete documentation.

## Batch 12: Design system and application shell

- **Objective:** Establish the visual identity before any screen.
- **Functionality:** Tokens, typography, light and dark themes, navigation, tables, filters, chart theme, signal strip, all states.
- **Implementation:** Recheck releases against TECHNOLOGY.md, including TypeScript 7; project-pinned Node.js LTS through pnpm; Vite, React and TypeScript; Tailwind tokens from DESIGN.md; Radix primitives; one ECharts theme; generated API client; a component gallery page.
- **Files:** `frontend/`, `frontend/pnpm-lock.yaml`, `.claude/rules/frontend.md`, updated `docs/DESIGN.md` and `docs/TECHNOLOGY.md`.
- **Dependencies:** Batch 11; Node.js 26 LTS and pnpm 12, both project-managed.
- **Database:** None.
- **API:** None, beyond fixes found while generating the client.
- **Frontend:** App shell, component gallery, signal strip, About panel with the SECOM credit.
- **Tests:** Component logic and states; axe on the gallery; keyboard checks; screenshots at three widths in both themes.
- **Acceptance:** The owner approves the look from the running gallery; no serious accessibility violations.
- **Commits:** `feat: add design tokens and app shell` · `feat: add data table and filters` · `feat: add signal strip and chart theme`
- **Risks:** Polishing without end: one review round, then refine in real screens. pnpm's Node.js download failing on Windows: use another per-project version manager, not the global Node.js.
- **Done when:** The owner has approved the visual direction.

## Batch 13: Overview and Signal explorer

- **Objective:** Build the product's lead screens: when failures rose, what shifted, and which signals differ.
- **Functionality:** Two complete screens with linked filters.
- **Implementation:** URL-held filters; trend with intervals; signals ranked by pass/fail difference and by shift over time; strip selection drives the page.
- **Files:** `frontend/src/features/{overview,signals}/`, `frontend/e2e/`.
- **Dependencies:** Batch 12.
- **Database:** Indexes only, if measured as needed.
- **API:** Small additions only if a screen proves a gap.
- **Frontend:** Overview, Signal explorer.
- **Tests:** Playwright journey from Overview to a signal; empty, error and loading states; axe.
- **Acceptance:** A shared URL restores the same view; uncertain differences are visibly marked.
- **Commits:** `feat: implement production overview` · `feat: implement signal explorer`
- **Risks:** Users inventing meanings for signals: state that names are column positions. 590 ticks on a phone: the strip scrolls, and search offers another route.
- **Done when:** Both screens work at desktop, tablet and phone widths.

## Batch 14: Inspection queue and Part detail

- **Objective:** Show how the model would rank parts and why, without implying it works on later production.
- **Functionality:** Ranked queue with capacity control; explained part; export of the current list.
- **Implementation:** Table with server paging; contributions chart with a text equivalent; the part's fingerprint on the signal strip.
- **Files:** `frontend/src/features/{queue,part}/`.
- **Dependencies:** Batch 13.
- **Database:** None.
- **API:** CSV export of the queue.
- **Frontend:** Inspection queue, Part detail.
- **Tests:** Journey from queue to part and back with place kept; keyboard-only run; screen-reader names for the chart.
- **Acceptance:** Three clicks from Overview to an explained part; exports carry the SECOM credit; parts without a score are explained.
- **Commits:** `feat: implement inspection queue` · `feat: implement part explanation view`
- **Risks:** Real results already known for these historical parts: keep them hidden until the user chooses to reveal them, so the queue reads like real use.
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
- **Implementation:** Multi-stage images running as a non-root user; Compose with health checks; SECOM downloaded and loaded on first start; image build and scan in CI; tagged releases.
- **Files:** `deploy/`, `.github/workflows/release.yml`, `docs/RUNBOOK.md`.
- **Dependencies:** Batch 15; a hosting decision if a public demo is wanted.
- **Database:** Migrations run on start.
- **API:** Security headers, rate limit on `/score`.
- **Frontend:** Performance budget and bundle splitting.
- **Tests:** Full Playwright suite against the containers; start from empty; restart keeps data; dependency audit.
- **Acceptance:** A clean machine with Docker reaches a working demo in under ten minutes; the SECOM credit is visible.
- **Commits:** `build: add production images` · `ci: add container build and scan` · `test: run end-to-end suite in CI`
- **Risks:** UCI unavailable at first start: give a clear message and accept a local copy. Hosting cost: decide before deploying.
- **Done when:** The documented start command works from a fresh clone.

## Batch 17: Documentation, demo and portfolio

- **Objective:** Present the work clearly and honestly.
- **Functionality:** Finished README, case study, model card, guided demo, screenshots.
- **Implementation:** Every number traced to a manifest; a five-minute demo script; limitations given their own section.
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

# After version 1.0.0

The owner asked on 2026-12-18 for all 75 features in [FEATURE_DISCOVERY_AND_PRODUCT_EVOLUTION.md](FEATURE_DISCOVERY_AND_PRODUCT_EVOLUTION.md) to be built (D-016). Each batch follows the proposal for what a feature does and where its limits lie. [FEATURE_STATUS.md](FEATURE_STATUS.md) says what exists.

## Batch 18: Clear and connected

- **Objective:** Make everything already known easy to reach, without hindsight.
- **Functionality:** S01 to S22 and M16.
- **Implementation:** Baselines from earlier periods; shifts split into readings and measuring; families; every figure saved with its source.
- **Files:** `analytics/history.py`, `analytics/families.py`, `api/explore.py`, `features/{drift,parts,data,report,reference}`.
- **Dependencies:** Batch 17.
- **Database:** A migration that keeps saved records.
- **API:** Typed routes, behind the limit on computing where they compute.
- **Frontend:** Screens in the approved design, with tables, keyboard use and saved figures.
- **Tests:** Planted answers for every method, false alarms on data without any, and the main journey in a browser.
- **Acceptance:** Each feature does what the proposal describes, or FEATURE_STATUS.md says what is missing and why.
- **Commits:** One for each coherent part, with checks passing.
- **Risks:** The scientific cautions in the proposal. They belong on the screens, not only in documents.
- **Done when:** All checks pass, and the status of each feature is recorded.

## Batch 19: Dated changes

- **Objective:** Say when the process changed, and which signals changed together.
- **Functionality:** M01, M06, M07, M15, M20, L01, L04.
- **Implementation:** Change points with ranges from block resampling; clustering of dates tested against stretches without planted changes.
- **Files:** `analytics/onsets.py`, `analytics/events.py`, `features/events`.
- **Dependencies:** Batch 18.
- **Database:** A migration that keeps saved records.
- **API:** Typed routes, behind the limit on computing where they compute.
- **Frontend:** Screens in the approved design, with tables, keyboard use and saved figures.
- **Tests:** Planted answers for every method, false alarms on data without any, and the main journey in a browser.
- **Acceptance:** Each feature does what the proposal describes, or FEATURE_STATUS.md says what is missing and why.
- **Commits:** One for each coherent part, with checks passing.
- **Risks:** The scientific cautions in the proposal. They belong on the screens, not only in documents.
- **Done when:** All checks pass, and the status of each feature is recorded.

## Batch 20: Control charts and the time machine

- **Objective:** Let users choose what to compare, how often to be alarmed, and what date it is.
- **Functionality:** M02, M03, M04, M05, M19, L02.
- **Implementation:** Individuals, EWMA and CUSUM charts; alarm budgets; references; every answer as of a date.
- **Files:** `analytics/spc.py`, `analytics/compare.py`, `features/{spc,compare,replay}`.
- **Dependencies:** Batch 19.
- **Database:** A migration that keeps saved records.
- **API:** Typed routes, behind the limit on computing where they compute.
- **Frontend:** Screens in the approved design, with tables, keyboard use and saved figures.
- **Tests:** Planted answers for every method, false alarms on data without any, and the main journey in a browser.
- **Acceptance:** Each feature does what the proposal describes, or FEATURE_STATUS.md says what is missing and why.
- **Commits:** One for each coherent part, with checks passing.
- **Risks:** The scientific cautions in the proposal. They belong on the screens, not only in documents.
- **Done when:** All checks pass, and the status of each feature is recorded.

## Batch 21: The evidence engine

- **Objective:** Show every claim with its test, and let users challenge any claim.
- **Functionality:** M11, M12, M17, M22, L03, L06, L08, X01.
- **Implementation:** A ledger from stored records; planted faults; a common detector interface; a sceptic that runs a fixed set of questions.
- **Files:** `evidence/`, `analytics/{faults,multivariate}.py`, `features/evidence`.
- **Dependencies:** Batch 20.
- **Database:** A migration that keeps saved records.
- **API:** Typed routes, behind the limit on computing where they compute.
- **Frontend:** Screens in the approved design, with tables, keyboard use and saved figures.
- **Tests:** Planted answers for every method, false alarms on data without any, and the main journey in a browser.
- **Acceptance:** Each feature does what the proposal describes, or FEATURE_STATUS.md says what is missing and why.
- **Commits:** One for each coherent part, with checks passing.
- **Risks:** The scientific cautions in the proposal. They belong on the screens, not only in documents.
- **Done when:** All checks pass, and the status of each feature is recorded.

## Batch 22: The quality workbench

- **Objective:** Remember what people concluded, and turn it into reports.
- **Functionality:** M08, M09, M10, M21, L07, L16, L17, X08.
- **Implementation:** One table of records with a validated shape for each kind, and an append-only history of changes.
- **Files:** `db/records.py`, `api/workbench.py`, `features/workbench`.
- **Dependencies:** Batch 21.
- **Database:** A migration that keeps saved records.
- **API:** Typed routes, behind the limit on computing where they compute.
- **Frontend:** Screens in the approved design, with tables, keyboard use and saved figures.
- **Tests:** Planted answers for every method, false alarms on data without any, and the main journey in a browser.
- **Acceptance:** Each feature does what the proposal describes, or FEATURE_STATUS.md says what is missing and why.
- **Commits:** One for each coherent part, with checks passing.
- **Risks:** The scientific cautions in the proposal. They belong on the screens, not only in documents.
- **Done when:** All checks pass, and the status of each feature is recorded.

## Batch 23: Other data and plant tools

- **Objective:** Accept other datasets, and add the tools a plant with better data needs.
- **Functionality:** L05, L11, L12, L13, L14, L15, L18, X10, X11, X13.
- **Implementation:** Uploads mapped to a common shape; monitoring only; plant tools shown on synthetic data.
- **Files:** `datasets/`, `plant/`, `features/{datasets,plant}`.
- **Dependencies:** Batch 22.
- **Database:** A migration that keeps saved records.
- **API:** Typed routes, behind the limit on computing where they compute.
- **Frontend:** Screens in the approved design, with tables, keyboard use and saved figures.
- **Tests:** Planted answers for every method, false alarms on data without any, and the main journey in a browser.
- **Acceptance:** Each feature does what the proposal describes, or FEATURE_STATUS.md says what is missing and why.
- **Commits:** One for each coherent part, with checks passing.
- **Risks:** The scientific cautions in the proposal. They belong on the screens, not only in documents.
- **Done when:** All checks pass, and the status of each feature is recorded.

## Batch 24: Model uncertainty and decisions

- **Objective:** Show how little the scores can carry, and which assumption decides a policy.
- **Functionality:** M13, M14, M18, L09, L10.
- **Implementation:** Refits on development parts only; holdout outcomes never read; plans written first.
- **Files:** `models/uncertainty.py`, `features/model`, `features/simulator`.
- **Dependencies:** Batch 23.
- **Database:** A migration that keeps saved records.
- **API:** Typed routes, behind the limit on computing where they compute.
- **Frontend:** Screens in the approved design, with tables, keyboard use and saved figures.
- **Tests:** Planted answers for every method, false alarms on data without any, and the main journey in a browser.
- **Acceptance:** Each feature does what the proposal describes, or FEATURE_STATUS.md says what is missing and why.
- **Commits:** One for each coherent part, with checks passing.
- **Risks:** The scientific cautions in the proposal. They belong on the screens, not only in documents.
- **Done when:** All checks pass, and the status of each feature is recorded.

## Batch 25: The virtual factory

- **Objective:** Offer a process whose true causes are known, for practice, teaching and testing.
- **Functionality:** X02 to X09 and X12.
- **Implementation:** A simulated process with hidden causes; sealed predictions; guided experiments; an assistant that only quotes the API.
- **Files:** `factory/`, `features/factory`.
- **Dependencies:** Batch 24.
- **Database:** A migration that keeps saved records.
- **API:** Typed routes, behind the limit on computing where they compute.
- **Frontend:** Screens in the approved design, with tables, keyboard use and saved figures.
- **Tests:** Planted answers for every method, false alarms on data without any, and the main journey in a browser.
- **Acceptance:** Each feature does what the proposal describes, or FEATURE_STATUS.md says what is missing and why.
- **Commits:** One for each coherent part, with checks passing.
- **Risks:** The scientific cautions in the proposal. They belong on the screens, not only in documents.
- **Done when:** All checks pass, and the status of each feature is recorded.

## Batch 26: Interface audit and polish

- **Objective:** Make every screen feel steady, clear and deliberate, without adding to what it shows.
- **Functionality:** No new feature. Places, forms, questions before deleting, waiting, motion, touch and accessibility.
- **Implementation:** Audit the running product first, then shared parts, then screens.
- **Files:** `frontend/src/ui`, `app`, and every screen that used its own version of a shared part.
- **Dependencies:** Batch 25. No new library.
- **Database:** Unchanged.
- **API:** Unchanged.
- **Frontend:** Shared fields, buttons, questions, notices and placeholders, then every screen moved onto them.
- **Tests:** `e2e/interaction.spec.ts`, in three browser engines.
- **Acceptance:** The audit in PROGRESS.md lists each finding with what was done about it.
- **Commits:** The interface, its tests, and the documents.
- **Risks:** Decoration that slows reading. DESIGN.md names what was left out, and why.
- **Done when:** All checks pass, and the screens were looked at in both themes and at three widths.

## Batch 27: Case study, demo and screenshots

- **Objective:** Make the public documents describe the product as it is now.
- **Functionality:** No new feature.
- **Implementation:** Read each statement against the running product, then take the pictures again.
- **Files:** `README.md`, `docs/CASE_STUDY.md`, `docs/DEMO.md`, `docs/ANALYTICS.md`, `docs/images/`.
- **Dependencies:** Batch 26.
- **Database:** Unchanged.
- **API:** Unchanged.
- **Frontend:** Unchanged.
- **Tests:** The claims tests also check the feature counts and the pictures.
- **Acceptance:** Every demo link opens what the text describes, with the same figures.
- **Commits:** The documents and pictures, the corrections, and the record.
- **Risks:** Overclaiming: each result keeps its range and its limits.
- **Done when:** All checks pass, and the pictures were looked at.

## Batch 28: Online demo

- **Objective:** Let anyone open the product from a link, without a server, a cost or an account.
- **Functionality:** Every screen, with recorded answers. What has none is worked out in the visitor's browser.
- **Implementation:** Record the real API's answers, run the same API under Pyodide, compare the two, publish on GitHub Pages.
- **Files:** `src/mqi/demo`, `frontend/demo`, `frontend/src/demo`, `.github/workflows/demo.yml`, `docs/HOSTING.md`.
- **Dependencies:** Batch 27. New library: Pyodide, for the demo only.
- **Database:** Unchanged. The demo has a copy of the results in SQLite.
- **API:** Unchanged, apart from two links in the answers of Ask.
- **Frontend:** Addresses work inside a folder of a site.
- **Tests:** `demo/check.mjs` against the real API, `demo/demo.spec.ts` in three browser engines.
- **Acceptance:** The public address shows the published figures, contacts no other site, and needs nothing running anywhere else.
- **Commits:** The demo, its workflow, and the documents.
- **Risks:** Numbers that differ in the browser: the build compares them, and stops.
- **Done when:** The tests pass against the public address.

## Batch 29: Documents and handoff

- **Objective:** Make the repository explain itself to a recruiter, a developer or an assistant who has nothing else.
- **Functionality:** No change to the product.
- **Implementation:** Compare each document with the code, correct it, then add what was missing.
- **Files:** `README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md`, `docs/`.
- **Dependencies:** Batch 28. No new library.
- **Database:** Unchanged.
- **API:** Unchanged. Its overview is written from the code.
- **Frontend:** Unchanged.
- **Tests:** Figures and counts in the README and the brief are compared with their sources.
- **Acceptance:** A resume or portfolio entry can be written from the repository alone, with no figure to guess.
- **Commits:** The API overview, the documents, and the record.
- **Risks:** Counts that age: the important ones are tested, the others carry a date.
- **Done when:** All checks pass, and every link works.
