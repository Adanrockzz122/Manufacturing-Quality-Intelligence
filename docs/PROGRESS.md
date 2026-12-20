# Progress

**Current state:** [version 1.0.0](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/releases/tag/v1.0.0) is published. Batches 18 to 25 have built or founded all 75 proposed features (D-016): 65 built, 6 that work only on synthetic or user data because SECOM lacks what they need, and 4 foundations with what is missing named. [FEATURE_STATUS.md](FEATURE_STATUS.md) lists each one. No new release has been made.
**Latest (2026-12-20):** Batch 29, a check of every document and a handoff for whoever comes next. The project is finished: [CONTRIBUTING.md](../CONTRIBUTING.md) says what must not change without approval.

---

## Batch 0: Environment and repository setup (2026-12-17)

**Implemented:** environment audit, local repository, documentation, a local code map, hygiene check, CI workflow, roadmap. No application code.

### Environment

| Item | Found | Verdict |
|---|---|---|
| Windows 11 Home, i5-12450HX, 12 threads | Build 26300 | Good |
| Memory | 15.7 GB, 5.4 GB free | Ample for SECOM |
| GPU | RTX 3050, 6 GB | Not needed |
| Disk | 93 GB free | Enough |
| Git | 2.53.0 | Ready |
| GitHub CLI | 2.105.0, signed in | Ready. Token lacks the `workflow` scope |
| Python | 3.11.0 | Left alone; the project gets its own 3.14 |
| Node.js, npm | 24.14.1, 11.11.0 | Left alone; the project gets its own Node.js 26 LTS |
| Docker, Compose | 29.9.3, 5.7.0 | Installed, not running. Needed from Batch 10 |
| VS Code | 1.150.0, with Python and Containers extensions | Ready |
| uv | Missing | Batch 1 |

**Files changed:** everything in the repository is new.

### Tests performed

| Test | Result |
|---|---|
| Hygiene check on the repository | Pass, 0 problems |
| Hygiene check against 7 planted problems | All 7 caught |
| Ignore rules for data, secrets, models, local settings | Pass |
| The installed code map tool matches its published package | Identical |
| It leaves the user's own settings unchanged | Pass, compared before and after |
| Its queries, status and hooks on Windows | Pass |
| Saving and recalling a lesson | Pass, once the files were tracked by Git |
| CI on GitHub | **Not run** |

**Commits:** see `git log`. A commit cannot contain its own hash, so each batch's hashes are recorded by the next one.

**Known limitations**

- CI has not run, because nothing has been pushed.
- Docker Desktop was not started, so containers are untested.
- Dataset figures come from public sources, not from the data.

### Revision: switch to SECOM (2026-12-17)

**Changed:** data dictionary, specification, architecture, design, testing, roadmap batches 2 to 16, decisions D-003, D-008 and D-009, and the project rules. The hygiene check now also blocks `.data` files.

**Environment:** the project moved to a permanent folder with a short path. Git history was restored, the long-path setting was removed, and the code map was set up again. Its hooks were then seen running by themselves.

**Batch 0 commits:** `d115b3b`, `a54016e`, `d10c4c2`.

**Not done:** SECOM has not been downloaded.

### Revision: technology standard and evaluation protocol (2026-12-17)

**Changed:** added TECHNOLOGY.md and the standing project rules; moved from Python 3.12 to 3.14, PostgreSQL 17 to 18, npm to pnpm, and TypeScript to a tested 6.0.3; made repeated stratified validation the basis for comparing models; fixed the go or no-go criteria in advance; recorded the GitHub decisions.

**Tested in a temporary folder:** dependency resolution on four Python versions and two platforms, and API client generation on TypeScript 6 (pass) and 7 (fail).

**Git:** this repository now commits with the GitHub no-reply address. The first four commits still carry the personal address. A trial rewrite on a copy kept every file, date, author name and message the same.

**Previous revision's commit:** `cbc665c`.

**Not done:** Batch 1 has not started. Nothing is installed, downloaded or pushed.

---

## Batch 1: Toolchain and quality gates (2026-12-17)

**Implemented**

- uv 0.13.16 and Python 3.14.11 for this user. The system Python 3.11.0 is unchanged.
- Locked environment, settings module, one check command, pre-commit hooks, VS Code setup, CI on Windows and Linux, MIT licence.
- Enforced module boundaries, and a block on `pip install`.

**Repository changes before the batch**

- Backed up everything to a bundle outside the project, and proved it restores.
- Rewrote four commit emails to the GitHub no-reply address. Files, dates, names and messages are identical. Commit IDs in this file were updated to match.
- Merged `docs/switch-to-secom` into `main` and kept the branch. `3a4ef19` is the technology standard commit, `487a5cd` the merge.

**Files changed:** `pyproject.toml`, `uv.lock`, `.python-version`, `LICENSE`, `.env.example`, `.pre-commit-config.yaml`, `.vscode/`, `.github/workflows/ci.yml`, `src/mqi/`, `tests/`, `scripts/`, and documentation.

### Tests performed

| Test | Result |
|---|---|
| Full check: hygiene, lint, format, types, boundaries, 36 tests | Pass |
| Same check in a fresh clone | Pass |
| Planted lint, type, test and boundary errors | All caught |
| Outdated lockfile | Rejected |
| Project interpreter used from a normal terminal | Pass |
| The code map's hook kept | Pass |
| CI on GitHub, Windows and Linux ([pull request 1](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/pull/1)) | Pass, 36 tests on each |
| Fresh clone of the public repository | Pass |
| Publication audit of every commit: secrets, data, binaries, emails | Pass |
| VS Code showing the project interpreter | **Not checked by eye**; the setting and file are in place |

**Commits:** `3e64c54`, `308caf1`, `519ab35`, `00cb754`, `740bde5`, and the publication update after them.

**Known limitations**

- The Ruff extension is not installed in VS Code. It is recommended when the folder opens. Until then, formatting happens on commit.
- The libraries for later batches, such as FastAPI, are installed and import correctly, but are otherwise untested.

---

## Batch 2: Data acquisition (2026-12-17)

**Implemented**

- One command, `uv run python -m mqi.data`, downloads SECOM, verifies it and writes a typed parts table.
- The archive is refused unless it matches a pinned checksum. A local copy can be used if UCI is unavailable.
- Malformed source files are rejected with a clear message.
- A synthetic generator with known planted properties, for tests.
- A CI job that runs the pipeline on the real data.

**Main findings**

- There are 590 signals, not 591, and 116 of them never change.
- 61 of the 104 failures fall in the first third of the parts. Time alone predicts failure with an AUC of 0.64, so the evaluation plan needs adjusting (D-012).
- Row alignment between the two files is supported by evidence but cannot be proved.

Details are in [DATA_DICTIONARY.md](DATA_DICTIONARY.md).

**Files changed:** `src/mqi/data/`, `tests/`, `pyproject.toml`, `.github/workflows/ci.yml`, and documentation.

### Tests performed

| Test | Result |
|---|---|
| Full check, 56 tests | Pass |
| Facts about the real data, 4 tests | Pass |
| Table rebuilt from nothing with a fresh download | Pass |
| Two downloads a few seconds apart | Identical |
| Data files ignored by Git | Pass |
| CI | See the pull request for `batch/02-data-acquisition` |

**Commits:** `77257fd`, `37081d0`, `6dc628a`, `8a6cf05`, and the documentation commit after them. Batch 1 ended with `0f478e2`, merged as `740afc6`.

**Known limitations**

- If UCI repackages the archive, the checksum will no longer match and the download will stop until someone reviews it. This is deliberate.
- The checks behind the row-alignment and time-only figures were one-off analyses. Batches 4 and 5 rebuild what they need as tested code.

---

## Batch 3: Data validation (2026-12-17)

**Implemented**

- Every build is validated before the table is written. Errors stop the build with a non-zero exit code.
- Four rules raise errors and five raise only warnings. They are listed in [DATA_DICTIONARY.md](DATA_DICTIONARY.md#validation).
- The code map was reviewed and kept (D-005).

**Finding:** SECOM passes with no errors and four warnings. The last few parts are less complete than the rest.

**Files changed:** `src/mqi/data/{schema,validate,__main__}.py`, `tests/`, and documentation.

| Test | Result |
|---|---|
| Full check, 73 tests, with a corrupted table for every rule | Pass |
| Facts about the real data, 5 tests | Pass |
| CI | See the pull request for `batch/03-data-validation` |

**Known limitation:** the thresholds for warnings (20%, 50%, one day) are judgements, not values from SECOM's authors.

---

## Batch 4: Exploratory data analysis (2026-12-17)

**Implemented**

- Tested statistics for failure rates, signal comparisons with and without allowing for time, drift, missing values and redundant signals.
- A notebook that runs from top to bottom, also in CI, and two charts.

**Findings:** see [EDA_FINDINGS.md](EDA_FINDINGS.md). Most links between signals and failure are caused by time. Eight signals keep a modest link within time periods, and they amount to about four separate ones.

**Holdout protection:** only the earliest 70% of parts were explored, so every option in D-012 stays open.

**Files changed:** `src/mqi/analytics/`, `notebooks/`, `docs/EDA_FINDINGS.md`, `docs/images/`, `tests/`, `pyproject.toml`, `uv.lock`.

| Test | Result |
|---|---|
| Full check, 88 tests | Pass |
| Real-data suite, 6 tests, including the notebook | Pass |
| False finds on shuffled synthetic data, 150 runs | 7% ignoring time, 5% within periods; target 5% |
| Real results shuffled within periods, 200 runs | Never as many finds as observed |
| CI | See the pull request for `batch/04-exploration` |

**Known limitations**

- The last two checks in the table were one-off runs. A smaller version of the first is in the test suite.
- The analysis runs signal by signal. Combinations of signals are left to the models.
- ipykernel and nbconvert were added instead of JupyterLab, because VS Code already opens notebooks.

---

## Batch 5, part A: Evaluation code (2026-12-17)

Batch 5 was split because its results depend on D-012. Part A contains everything that does not.

**Implemented**

- Splits: a holdout that never divides parts tested at the same moment, repeated stratified folds, and expanding time windows.
- Measures with bootstrap intervals, a corrected comparison between models, and a permutation test.
- Baselines: no skill, logistic regression and random forest. Every step that learns from data is fitted inside the training fold.
- A manifest per run, and a command that reruns it and checks that the results are identical.
- The holdout share, the number of windows and the first training share must be given explicitly. There are no defaults to apply by accident.

**Not done, and waiting on D-012:** the time-only baseline, results by period, any run on SECOM, the model card and the feasibility report.

**Files changed:** `src/mqi/models/`, `tests/`, `pyproject.toml`, `uv.lock`, and documentation.

| Test | Result |
|---|---|
| Full check, 128 tests | Pass |
| Real-data suite, 6 tests | Pass |
| All five leakage tests | Pass |
| Selecting signals before splitting, on purpose | Caught: noise then scores an AUC above 0.7 |
| Measures compared with scikit-learn | Match |
| CI | See the pull request for `batch/05a-evaluation-code` |

**Known limitations**

- The random forest is slow, so it was reduced from 300 trees to 100. The full protocol for all three baselines takes about 14 minutes on this machine.
- The permutation test shuffles results across the whole period. If D-012 is approved, shuffling within periods would be the stricter version.

### Correction: permutation test (2026-12-17)

A full-size rehearsal on synthetic data gave the no-skill model a p-value of 0.010, which is impossible for a model that ignores the signals. Shuffling the results had unbalanced the folds, so the scores expected by chance came out too low and every model looked too significant.

The test now shuffles which part has which signals and leaves the results in their folds. The no-skill model gets exactly 1, and 40 runs on pure noise average 0.50. No result on SECOM was affected, because none exists yet.

The rehearsal also confirmed that a run reproduces exactly from its manifest.

---

## Batch 5, part B: First results on real data (2026-12-17)

**Implemented:** the approved D-012 changes: a time-only baseline, ROC-AUC within periods, shuffling within periods, a 25% holdout and two later windows.

**Results:** in [MODEL_CARD.md](MODEL_CARD.md). The random forest shows modest skill beyond chance and timing. The logistic regression does not. The holdout has not been scored.

| Test | Result |
|---|---|
| Full check, 134 tests | Pass |
| Real-data suite, 6 tests | Pass |
| A model that only recognises dates | Good overall score, no skill within periods, as intended |
| Results came from a committed, unmodified version of the code | Pass, `e73b2d7` |
| Time-only result rerun from its manifest | Identical |
| CI | See the pull request for `batch/05b-baselines` |

**Known limitation:** later-production results rest on 22 failures, too few to confirm or rule out skill.

---

## Batch 6: Feature engineering (2026-12-17)

**Implemented:** preparation steps shared by training and scoring, and an ablation that measures each one. The rule for keeping a step was committed (`3f25cbc`) before any result was seen.

**Results:** in [FEATURES.md](FEATURES.md). Dropping mostly empty and redundant signals costs nothing and roughly halves their number. Keeping only 20 or 40 signals, missing-value flags and ranks were rejected for the random forest.

| Test | Result |
|---|---|
| Full check, 143 tests | Pass |
| Real-data suite, 6 tests | Pass |
| One part is prepared the same alone or in a batch | Pass |
| Batch 5 logistic result after the refactor | Identical |
| CI | See the pull request for `batch/06-features` |

**Known limitation:** steps were tested one at a time, and effects below about 0.05 in PR-AUC are invisible with 80 failures.

---

## Batch 7: Advanced models and imbalance (2026-12-17)

**Implemented:** three candidates, four ways of handling rare failures, a selection rule in code, sigmoid calibration, a model store that refuses altered files, and a holdout stage that runs once.

**Results,** in full in [MODEL_CARD.md](MODEL_CARD.md):

| Stage | Result | Commit that produced it |
|---|---|---|
| Rare failures | No method helped enough to adopt | `c8a2393` |
| Candidates | LightGBM is the only one to meet every criterion, two of them by less than 0.01 | `c8a2393` |
| Calibration | Adopted by its rule | `64ff46b` |
| Holdout | ROC-AUC 0.539 (0.425 to 0.650). Read as inconclusive; no skill seen | `1c48a15` |

**Go or no-go:** *go* by the letter of the criteria. The holdout casts doubt on leading with failure prediction, so the positioning is put to the owner as D-013.

| Test | Result |
|---|---|
| Full check, 159 tests | Pass |
| Real-data suite, 6 tests | Pass |
| A second holdout run | Refused |
| Holdout results cannot change the fitted model | Pass |
| CI | See the pull request for `batch/07-model-selection` |

**Corrections made along the way**

- What "clearly contradicts" means for the holdout was undefined. It was defined and committed before the holdout was scored.
- The rule that a complex model must clearly beat logistic regression was missing from the code. It has been added, and the choice is unchanged.

**Known limitations**

- Risks are overestimated for later production: 8.9% predicted against 3.1% actual.
- The holdout has been used. Any further change to the model cannot be confirmed with SECOM data.

---

## Batch 8: SHAP explainability (2026-12-17)

**Implemented:** explanations for linear, random forest, LightGBM and calibrated models; a stability check across folds; and a command that scores and explains all 1,097 parts after the first training window, each with a model fitted only on earlier parts.

**Findings:** in [MODEL_CARD.md](MODEL_CARD.md#what-drives-the-scores). Two signals matter in every fold, 31 reach the top ten at least once, and one important signal tracks time rather than failure.

| Test | Result |
|---|---|
| Full check, 167 tests | Pass |
| Real-data suite, 6 tests | Pass |
| Contributions add up to the model's output, for every model type | Pass |
| Changing holdout results does not change any score | Pass |
| CI | See the pull request for `batch/08-explanations` |

**Known limitation:** contributions are in log-odds before calibration, so they do not add up to the displayed risk.

---

## Batch 9: Quality analytics, prioritisation and simulation (2026-12-17)

**Implemented:** trends, signal summaries, shift detection, model health, the inspection queue, capacity curves, and a policy simulator. One command builds every table the interface needs.

**Findings:** in [ANALYTICS.md](ANALYTICS.md). The process keeps shifting, the links between a few signals and failure persist, and with today's model random inspection beats risk-based inspection at a 20% budget.

| Test | Result |
|---|---|
| Full check, 182 tests | Pass |
| Real-data suite, 6 tests | Pass |
| Simulator against hand-worked cases and extremes | Pass |
| Shift detection: false alarms on independent data | About 5%, as intended |
| CI | See the pull request for `batch/09-analytics` |

**Known limitation:** shift counts are inflated, because neighbouring parts are alike and the test assumes they are independent.

---

## Batch 10: Database and loading (2026-12-17)

**Implemented:** a PostgreSQL 18.7 service for local use, the schema with its first migration, and a loader that replaces all results in one transaction and keeps saved scenarios.

| Test | Result |
|---|---|
| Full check, 188 tests | Pass |
| Real-data suite, 6 tests | Pass |
| Database suite on real PostgreSQL, 6 tests | Pass |
| Loading twice | Identical contents |
| A load that fails halfway | Old results unchanged |
| Full load of SECOM | 18 s; the limit is 60 s |
| Main queue query | At most 4 ms in 20 runs; the limit is 100 ms |
| CI | See the pull request for `batch/10-database` |

**Known limitation, since resolved:** the fitted model existed only on the computer that scored the holdout. `mqi.models.refit` now rebuilds it.

---

## Batch 11: Quality analytics API (2026-12-17)

**Implemented:** endpoints for every planned screen, live scoring, the policy simulator and saved scenarios; one error format; a log line per request; and a published description that the interface's types will come from.

**Every response that contains a risk also carries the holdout result as a caution,** so no screen can show a risk without it.

| Test | Result |
|---|---|
| Full check, 190 tests | Pass |
| Real-data suite, 6 tests | Pass |
| Database and API suite on real PostgreSQL, 33 tests | Pass |
| Live scoring against stored scores | Identical |
| Speed on SECOM, 95th percentile, 40 calls each | 9 to 73 ms for reads and scoring, 140 ms for simulation; the limit is 300 ms |
| CI | See the pull request for `batch/11-api` |

**Improvement made along the way:** scoring took 709 ms at first, because the explainer was rebuilt each time. LightGBM's own SHAP values are identical and take it to 73 ms.

**Known limitations**

- There is no login. The API is for this computer, or for a demo behind something that adds one.
- The first call to `/score` takes about 0.3 s, because it loads the model.

### Addition: refit command (2026-12-17)

`uv run python -m mqi.models.refit` rebuilds the published model on any computer without touching the holdout. Its scores and decision threshold are identical to the original's on all 1,567 parts.

A fresh clone of the public repository was rebuilt from nothing, from the SECOM download to the analytics tables. It took six and a half minutes, and all nine result files were identical.

## Batch 12: Design system and application shell (2026-12-17)

**Implemented**

- D-013 accepted: the product leads with process monitoring. README, specification, roadmap and design now say so.
- `frontend/`: design tokens, light and dark themes, navigation in two groups, signal strip, sortable table, filters held in the address, two charts with a table view, labels, loading, empty and failed states, About panel with the SECOM credit.
- The API client is generated. Operation names in `docs/openapi.json` were shortened for it; no route or response changed.
- A component gallery at `/gallery`, on synthetic data. Unbuilt screens say which batch brings them.
- A frontend job in CI.

**Bugs found while testing**

| Bug | How it was found | Now covered by |
|---|---|---|
| With reduced motion on, every tick and chart was drawn in one wrong colour | Looking at screenshots. Every test passed | A test of the pixels and fills drawn, confirmed to fail without the fix |
| Switching a chart to its table showed an empty table | Browser test | The same test |
| The navigation rail was outside any landmark | axe | The same scan |

**Tests**

| Check | Result |
|---|---|
| Component tests | 35 pass |
| Browser tests | 17 pass, including axe with no violations at three widths in both themes |
| Python checks | 193 pass |

**Known limitations**

- Nothing shows real data yet, apart from the published holdout figure.
- Not tested with a real screen reader, or in Firefox or Safari.
- `Ctrl+K` search is left for Batch 13, when there is something to search.

## Batch 13: Overview and Signal explorer (2026-12-17)

The owner approved the visual direction before this batch began.

**Implemented**

- **Overview:** failure rate and share of shifted signals by period. Selecting a period shows which signals shifted, and links to each.
- **Signals:** every signal coloured by its shift or by its link to failure. The selected signal is drawn part by part through time, with its spread and its shift in each period. A table sorts and filters all 590.
- `Ctrl+K` opens any signal by name or number.
- Period, signal and filters live in the address, so a link restores the view.
- **API:** `/api/periods/{period}/shifts` gives each signal's shift in one period. The Overview could not be built without it. Migration `0003` stores the values.

**Findings**

- In the last period, most of the largest shifts come from signals being measured far more often than before. The screen first showed them without saying so. See [ANALYTICS.md](ANALYTICS.md#shifting-signals).
- In these results, every shift index above 0.2 also passes the test against chance. Grey on the strip therefore means "did not shift".

**Tests**

| Check | Result |
|---|---|
| Component tests | 46 pass |
| Browser tests | 33 pass, including axe at three widths in both themes |
| Database and API | 36 pass |
| Python checks | 194 pass |
| Both screens against the real API | Looked at in both themes, on wide and phone screens. No console errors |

**Known limitations**

- CI tests the screens with made-up answers that share the API's types. The real API was only checked by hand.
- The weekly failure table is in the API but not on a screen: the weeks hold very different numbers of parts, and periods are fairer to compare.

## Batch 14: Inspection queue and Part detail (2026-12-17)

**Implemented**

- **Inspection queue:** the holdout parts ranked by score, with a capacity control, and what the model expects to find against what testing found. Results stay hidden until asked for. `J`, `K`, `Enter` and `Esc` cover the whole job.
- **Part detail:** how far the part sits from usual on every signal, then its score with the reasons. Parts without a score say why.
- **Export:** `/api/parts/export` gives the chosen parts as CSV. The credit and the holdout result are its first lines.
- The holdout result is on both screens, as D-013 requires.

**Fixed:** a signal that never varies was reported as having no distance from usual, so the interface would have called it unmeasured. Its distance is now zero.

**What the screens show**

- Of the 39 highest-scored parts, a tenth of the holdout, none failed. Picking 39 at random would find 2.4 on average.

**A lead, not a finding**

Parts that are unusual on many signals failed more often: 14.4% of the most unusual tenth, against 6.6% overall. Within periods the link is weak (AUC 0.556, p = 0.03). It was a single look at data already explored, including the holdout, so it shows nothing yet and is not used anywhere.

**Tests**

| Check | Result |
|---|---|
| Component tests | 48 pass |
| Browser tests | 46 pass, including a keyboard-only run and axe at three widths in both themes |
| Database and API | 40 pass |
| Python checks | 194 pass |

**Known limitations**

- The queue shows the holdout parts only. The API can also give the two earlier scored windows.
- The chart's own drawing is not read by screen readers. Its summary and table are.

## Batch 15: Model and Policy simulator (2026-12-17)

**Implemented**

- **Model:** opens with the verdict, written from the intervals. Then whether skill lasted from development to later production, predicted against actual failure rates, calibration, every model on the holdout, precision and recall, what drives the scores, and the limits.
- **Policy simulator:** six assumptions, none of them suggested. The result shows following the model beside picking at random, what it takes to break even, and how the saving changes with the share of failures found. Assumptions can be saved, opened and deleted.
- **Simulated** is inside the result box, so it stays with the figures in print and in screenshots.
- **API:** `/api/model` now gives typed evidence in place of an untyped record. It includes the development results, so the two can always be shown together.

**Decisions within the batch**

- The threshold explorer is the capacity control on the inspection queue, not a second copy on the Model screen.
- The interface repeats one line of the simulator's arithmetic, to draw its chart. `tests/simulator_cases.json` is checked by both Python and TypeScript.

**Found while testing**

- The charting library had slipped into the first page load, which grew to 976 kB. The build's size limit caught it, and the first load is back to 403 kB before compression.

**Tests**

| Check | Result |
|---|---|
| Component tests | 69 pass |
| Browser tests | 57 pass, including axe at three widths in both themes |
| Database and API | 40 pass |
| Python checks | 197 pass |

**Known limitations**

- Saving a scenario needs the database, and anyone who can reach the API can delete one. There is no login.
- With made-up costs, the simulator shows what matters for a decision, not what anything is worth.
- Still not tested with a real screen reader, or in Firefox or Safari.

## Batch 16: Integration, deployment and delivery (2026-12-17)

The owner chose local only, with no public demo (D-014).

**Implemented**

- One image for the API and the interface, and `deploy/product.yaml` to start it with its database. The first start prepares everything; later ones see that nothing has changed.
- Protection for an app without a login: only `localhost` is answered, pages carry a content security policy, and computing and request sizes are limited.
- The container runs without root and cannot write to its own files.
- CI builds the product, starts it from empty, runs every browser test against it, restarts it and scans it. A tag drafts a release.

**Rehearsed by hand**

| Situation | Result |
|---|---|
| First start, with nothing prepared | 6 min 34 s to build on a slow connection, 3 min 19 s to prepare |
| Restart | 16 s, saved scenario kept |
| UCI unreachable | Stops with instructions. The app does not start half-loaded |
| Wrong `secom.zip` | Refused, with both checksums |
| UCI unreachable, correct local copy | Works |
| Container's answers against the development API | Six endpoints equal to 14 digits |

**Found while testing**

- A new suite uses the finished product with the real data. It found an accessibility fault on the queue, in a state the earlier tests had not scanned. Both states are now covered.
- Running five browsers at once made a 16 GB laptop time out. Two is now the limit.

**Tests**

| Check | Result |
|---|---|
| Component tests | 69 pass |
| Browser tests, with made-up answers | 57 pass |
| Every browser test against the containers | 63 pass, including 6 with the real data |
| Database and API | 40 pass |
| Python checks | 212 pass |

**Known limitations**

- Tested on Windows and, in CI, on Linux. Not on a Mac, or on ARM.
- The image is about 1 GB, mostly scientific libraries.

## Batch 17: Documentation, demo and portfolio (2026-12-17)

**Implemented**

- README rewritten to give the problem, approach, finding and result in its first screen, with the independence statement beside them.
- [Case study](CASE_STUDY.md), including five mistakes and how each was found.
- [Demo script](DEMO.md) with a direct link for each step, and answers to likely questions.
- Screenshots of the finished product with the real data.
- `tests/test_claims.py` ties the model figures in the public documents to the stored results.

**Checked**

| Check | Result |
|---|---|
| Every figure in the case study and demo, against the running product or the stored results | Done. Two errors in the draft were corrected |
| README commands on a fresh clone of the public repository | Pass, including the Docker start from empty |
| Python checks | 219 pass |

**Known limitations**

- The figures about shifts and linked signals are checked by the real-data browser tests, not by `test_claims.py`, because they need the dataset.

## Audit of the finished project (2026-12-17)

**Claims**

| Finding | What was done |
|---|---|
| **Wrong claim.** The product presented 14 signals as linked to failure, and ANALYTICS.md said the links had persisted. A check planned and committed before it ran shows they did not: an average AUC of 0.506 (0.440 to 0.576) in later parts, p = 0.44 | Corrected on every screen and in every document (D-015) |
| **Mismatched models.** Development results came from the model before calibration, the holdout result from the model after it. Calibration changes the ranking, although a comment said it did not | Both now describe the calibrated model. The model card shows both, and says that calibration made later production slightly worse |
| **Untested assumption.** The shift test treats neighbouring parts as independent | Tested against scattered stretches of the same timeline. Every period still stands out, for three stretch lengths. The Overview shows the expected count |

Nothing about the model, its criteria, its evaluation or its holdout result changed. The holdout was not scored again.

**Engineering**

| Finding | What was done |
|---|---|
| A null character in a search, a filter or a scenario name caused an internal error | Refused as invalid |
| With the interface installed, a wrong method on an API address gave 404 instead of 405 | The interface leaves API addresses alone |
| `--reproduce` worked for the baselines only | Works for the candidates too |
| The interface was tested in one browser engine | Chromium, Firefox and WebKit, also in CI. No fault was found in the product, one in a test |
| After the audit was merged, CI failed on `main`. One test reloaded the page before a save had reached the server | The test waits for the save. It had passed on the pull request by luck |
| A slow accessibility scan led to a slow page: stepping through signals took 0.9 s in Firefox and 1.2 s in WebKit | 0.4 s and 0.5 s. The table draws 50 rows until asked for all, and the chart with 1,500 dots uses a canvas. Both were measured |
| The coverage target was written down but not enforced | Enforced by `scripts/check.py`. Features, models and analytics are at 92% or more each |
| Stale statements in five documents | Corrected |

**Checked and found sound:** fitting inside folds, tied scores, inspection budgets, interval and comparison methods, the sealed holdout, data parsing and checksums, hostile API input, response times (95th percentile at most 98 ms), upgrading an existing installation in place, and each batch's acceptance criteria.

**Reproduced**

| Record | Result |
|---|---|
| Robustness checks, run twice | Identical |
| Five model records: both logistic regressions, both random forests and LightGBM | Identical, recomputed from scratch |
| Calibration of LightGBM | Identical, recomputed from scratch |

**Tests**

| Check | Result |
|---|---|
| Python checks | 234 pass |
| Database and API | 41 pass |
| Component tests | 72 pass |
| Browser tests, with made-up answers | 59 in each of three engines |
| Real product with real data | 6 in each of three engines |

**Not tested:** a real screen reader, a Mac, or ARM.

## Release 1.0.0 (2026-12-17)

**Changed:** the version in both packages. The API had its own copy of the version, which the release check did not cover. It now reads the package's version.

No result, model or evaluation changed.

**Published:** by the owner's decision, after every check passed on the pull request, on `main` and on the tag. It was the first real run of the release workflow. The repository's description on GitHub no longer says that the project predicts failures.

## Batch 18: Clear and connected (2026-12-18)

**Implemented:** all 22 small features and the drift map (M16).

- **No hindsight on part pages.** The usual range comes from earlier periods only. The published counts of shifts in readings alone (139 to 204) came out identical in the new code, which was written separately.
- **Families.** The 474 signals that vary form 242 families that move together within periods, so a count of shifted signals overstates how much happened.
- **The first start shows its progress in the browser.** The app now starts before the preparation ends, and reports itself ready only afterwards.
- **The API page needs no internet.** The usual viewer was tried and dropped, because its package brings a telemetry dependency. A small page of our own replaced it.

**Tests:** New tests cover look-ahead, kinds of shift, families, saved files and the new screens in light and dark.

**Known limitations**

- The usual range moves in steps, one period at a time, not part by part.
- Families are found over the whole record, so they describe it and do not predict.

## Batch 19: Dated changes (2026-12-18)

**Implemented:** M01, M06, M07, M15, M20, L01, L04. The Overview now leads to two dated events instead of only counts per period.

- The method was tried on data without changes before it was used on SECOM. False dates came out at 1%, the rate it aims for.
- The first failure rate alarm kept ringing for ever after one lasting change, because it compared with the start of the record. It now learns the usual rate again after each alarm.

**Known limitations**

- An event says that signals changed together. SECOM has no log that could say why.
- The first event only just passes its limit. It should be read with care.
- Building the results takes about 80 seconds longer.

## Batch 20: Control charts and the time machine (2026-12-18)

**Implemented:** M02, M03, M04, M05, M19, L02, in a new Workbench group.

- Browser tests for these screens use answers recorded from the real API on synthetic data (`scripts/record_answers.py`). Writing such answers by hand would have tested my imagination.
- The expected count for any stretch uses fixed bins, which turns minutes into half a second.
- An approximation for the EWMA chart breaks down at very strict limits, so the search for a limit stays below them.

**Known limitations**

- The alarm budget's table assumes independent readings with a bell shape. The screen says what really happens on this record beside it.
- Checkpoints are about a week apart.
- The first start takes about two minutes longer.

## Batch 21: The evidence engine (2026-12-18)

**Implemented:** M11, M12, M17, M22, L03, L06, L08, X01.

- **The textbook multivariate chart flags 93% of unseen parts here.** Limits set on left-out parts flag 0.8%. Both are shown on the screen.
- **No method beat the stability index** on planted faults, so it stays.
- **A lapse:** the plan for that comparison was written before the run, but a style check refused the commit and the results were read before it went through. ANALYTICS.md and the ledger both say so. A plan now has to be in the log before a run starts.
- Results can be worked out again inside the product, in a process of its own. Dated changes and events came out identical to nine digits.

**Known limitations**

- The sceptic handles two kinds of claim.
- The whole-process chart treats a missing reading as usual, so it does not see a silent sensor.
- Reproductions are forgotten when the product restarts.

## Batch 22: The quality workbench (2026-12-18)

**Implemented:** M08, M09, M10, M21, L07, L16, L17, X08.

- **Notes, cases, saved views, accepted stretches and report editions** share one table. A reload never clears it. Every change is kept in a history that a database trigger refuses to alter, also for whoever runs the database commands by hand.
- **A report edition is fixed on the server** from stored values, in fixed sentences, and says what differs from the one before.
- **Sign-in is off unless someone turns it on.** With it on, nothing is read without an account. Passwords are stored with scrypt, and sessions only as hashes.
- One page was wider than a phone in Firefox only. Columns in a grid may now shrink everywhere.

**Known limitations**

- Two people editing one case: the second is told to load it again. Nothing is merged.
- There is no connection to a company's own sign-in, and no encryption. The product must stay on one computer.
- Process memory compares signals only. With two events in SECOM it has little to remember.

## Batch 23: Other data and plant tools (2026-12-18)

**Implemented:** L05, L11, L12, L13, L14, L15, L18, X10, X11, X13.

- **Any table of parts can be brought in** as a CSV file and gets the Monitoring screens. SECOM brought in this way gives the published shift counts exactly, and the same two events.
- **The plant tools were checked against published examples:** the gauge study against the AIAG manual (four mean squares and three variance components), and fractional designs against Box, Hunter and Hunter (runs, resolution and balance).
- I first remembered one of the published gauge figures wrongly (0.04588 for 0.04598). The pooled figure, also published, is only consistent with the second.
- Simulated lines are labelled Simulated everywhere. They exist so that the fleet, traceability and private summaries can be shown, and describe no real plant.
- A table brought in is worked out in a process of its own. Its first test showed that the process used another database: it now gets the app's own settings.

**Known limitations**

- Gauge studies, capability, traceability and the fleet cannot be shown on SECOM, which has no repeated readings, limits, machines or second line.
- Live parts arrive through the API or a watched folder. There are no adapters for MQTT or OPC UA.
- Plug-ins run inside the product. Only install ones you trust.

## Batch 24: Model uncertainty and decisions (2026-12-18)

**Implemented:** M13, M14, M18, L09, L10. The published model, its evaluation and its results are unchanged.

- **The plans came first.** Both studies were planned in `docs/ANALYTICS.md` and committed (5490f49) before either was run. Both fit models on development parts only, and neither reads a holdout result.
- **How sure is each rank (M14)?** Over 40 refits, half of the 392 holdout parts moved across more than 225 places. Of the 54 parts usually in the riskiest fifth, 2 stayed within 40 places. The model's ranking of single parts carries very little.
- **Would refitting have coped better (L09)?** On the later 705 development parts, with 22 failures, ROC-AUC within blocks was:
  - never refitting: 0.66 (0.54 to 0.77);
  - refitting on everything so far: 0.61 (0.48 to 0.74);
  - refitting on recent parts only: 0.55 (0.42 to 0.68).
  Every interval of the difference from never refitting includes zero, as the plan expected.
- **Declining (L10).** Parts unlike what their model learned from are not scored. The limit was set so that about 5% of ordinary parts are declined by chance. The share declined was 13% and 21% in the two development windows, and 16% of the holdout: later parts really are unlike earlier ones. Too few failures exist to say whether declining helps.
- **Sandbox (M13)** moves up to six readings within where 98% of real readings lie. **Policy explorer (M18)** shows which guess decides whether a policy pays, and a map of costs where each wins.

**Known limitations**

- The rank ranges and the declining have not been checked against outcomes, and cannot be on SECOM without reading the holdout again.
- A moved reading in the sandbox can make a part that never existed, because signals move together. The screen says so.

## Batch 25: The virtual factory (2026-12-18)

**Implemented:** X02, X03, X04, X05, X06, X07, X09, X12. Everything from the factory is labelled Synthetic.

- **Virtual factory (X02).** Five hidden conditions drive 30 signals; failures depend on three of them. Four kinds of fault can be planted, one of which changes only the measuring. A run becomes a table under Other data, so every monitoring screen reacts, and the truth stays hidden until asked for. In a run on the real stack, a heater fault planted at part 900 was found as an event from part 900.
- **Quality gym (X03).** One hidden fault and 20 tests. Confidence is scored with the Brier rule, and signals named wrongly count as false conclusions. On a process with no fault, the before-and-after test raised an alarm on at most 15% of steady signals; on signals that change naturally (batches, wear, humidity) it raises more, which is part of the challenge.
- **Sealed forecasts (X04).** Each forecast is hashed with the one before; a database trigger refuses to alter or delete forecasts and outcomes. Evidence is an e-value. It is not run on SECOM, whose outcomes are known.
- **Guided experiments (X05).** Exact Bayesian updates of main effects and pairs; the run that would shrink uncertainty most is proposed from the user's own limits, and a person approves each one. Simulated process only.
- **Ask (X06).** No language model. Answers come from the product's own documents with a receipt for every number. Asked why, it says records cannot tell; a test asks ten questions and checks that no answer explains a failure.
- **Process landscape (X07)** with its shuffled twin; **causal readiness (X09)** checked on textbook diagrams (confounder, collider, mediator); **dossiers (X12)** for the model and four monitors, gaps first, claiming no standard.
- Migration 0007 adds `factory_run`, `forecast` and `forecast_outcome`, none of which a load clears.

**Known limitations**

- The gym's scoring weights are a choice, not a validated measure of skill.
- The assistant understands questions about dates, signals, failures and the model only.
- A seal proves order only to someone else who holds the hashes.

### What remains

1. ~~Merge the open pull requests for batches 24 and 25 once every check passes.~~ Done: #31 and #32.
2. The README lists the new screen groups. The case study, the demo and the screenshots still show version 1.0.0 only.
3. The four foundations need what FEATURE_STATUS.md names: MQTT and OPC UA adapters (L15), a company's own sign-in and encryption (L17), years of cases (X08), and isolated plug-ins with a catalogue (X10).
4. A new release would need the user's approval. None has been made.

## Paused before the UI/UX audit (2026-12-18)

**State:** `main` holds all 25 batches. Pull request #32 merged after all nine CI checks passed. Its first run had failed: a database test expected "Press line" to come first on the fleet screen, but the gym test now adds a line too. The test now looks the line up by name, and all 104 database tests pass. There are no open pull requests and no unfinished CI runs. No release has been made since 1.0.0.

**Stopped, not removed:** the development API and interface servers, and the Docker stacks `mqi` (development database) and `mqi-product` (product). They were stopped with `docker compose stop`, so their containers, volumes and images remain. The rehearsal stacks `mqi-drill`, `mqi-final` and `mqi-visitor` from the 1.0.0 release checks were already stopped, and their volumes are kept.

**Cleaned:** test output, caches and temporary copies made while working. Each was checked first: every commit was already in this repository, and every data file was a copy of `data/raw` or synthetic. Backups in `../Manufacturing-Quality-Intelligence-backup`, `data/`, `artifacts/`, `.env` and every Docker volume are untouched.

### To resume

1. Start Docker Desktop, then the database: `docker compose --env-file .env -f deploy/compose.yaml up -d --wait` (RUNBOOK, "Database").
2. Check that everything still holds: `uv run python scripts/check.py`, then `uv run pytest -m database`.
3. Start the API and the interface as RUNBOOK's "API" and "Interface" sections describe. For the packaged product: `docker compose -f deploy/product.yaml up --build --wait`.

### Next

1. **UI/UX audit**, run as its own piece of work: every screen group in both themes and at phone width. Weigh the 25 batches' added screens against DESIGN.md. Record findings before changing anything.
2. Bring the case study, the demo and the screenshots up to date with the screens added since 1.0.0.
3. The four foundations still need what FEATURE_STATUS.md names: L15, L17, X08 and X10.
4. A new release needs the owner's approval.

## Batch 26: Interface audit and polish (2026-12-20)

**Audited:** 49 screens at 52 addresses of the running product with the real data, at 1440, 820 and 390 px and in the dark theme. Every one was measured, and most were also looked at in each form. A case, a report edition and a gym round were looked at with test data. The code behind them was read too. The findings were settled before anything was changed.

| Found | Changed |
|---|---|
| Content jumped as answers arrived: up to 1,133 px on a wide screen and 2,035 px on a phone, with a slow API | Placeholders have the measured height of their content. With the same slow API the jumps that remain are mostly under 30 px |
| Because of that, a press on "Delete" could miss. CI caught it once, on pull request #33 | Saved scenarios stand above the slow block, and a test holds the answer back to check |
| Workspaces and stretches were deleted at one click. Elsewhere the question replaced the button under the pointer | One dialog asks everywhere, names the thing, and puts the focus on "Keep" |
| Leaving a case lost unsaved work. `Esc` while writing a note left the page | A question before leaving. `Esc` in a field stays |
| A failed request locked Guided experiments for good. Several errors were never shown | Every request shows its error and can be repeated |
| Part 1398 showed a score of 22.6% on its own page, and "Not scored" in the queue | Its page says that the queue gives it no score, and why |
| The bars in "What decides it" each had a scale of their own, so their zero lines did not match | One scale and one zero line |
| The sandbox said "barely varies" about every signal until its ranges had loaded | It waits, and says so |
| Most disabled buttons gave no reason | Those that wait for something to be filled in say what |
| "Back" opened a list at its top | It opens where it was left, on the same row |
| Every page had the same browser title, and new pages were silent to screen readers | Own titles, and an announcement |
| The fleet page was 228 px wider than a phone | Tables scroll in their own space, and fade where they go on |
| The foot of the menu was cut off on low windows | It stays in view, or scrolls with the screens |
| Chart tools, number columns, minus signs, dates and plurals varied | One look for each. Plain numbers line up on the right |

Also: short motion where something changes, larger controls for fingers, search that starts with recent pages, the code of a screen fetched on hover, the next signal fetched ahead of `J`, and steps shown while a table is brought in. [DESIGN.md](DESIGN.md#interaction) holds the rules, including what was left out on purpose.

**Unchanged:** every analysis, figure, criterion and published result, the API, the database, and the dependencies.

### Tests performed

| Test | Result |
|---|---|
| Interface: format, lint, types, unit tests | Pass, 114 unit tests |
| Browser tests in Chromium, Firefox and WebKit | 390 passed, 18 skipped because they need the packaged product. After two last small edits, the 82 tests of the files they touch passed again in Chromium |
| Simulator test against the real API | 36 of 36 runs, 12 in each engine. Before the last fix, 6 of 36 found an unnamed table column, which is now named |
| `scripts/check.py` | Pass: 357 tests. 93% coverage of features, models and analytics, where the target applies |

**Known limitations**

- Heights are measured with today's results. Very different results would move content again, though never by as much.
- Accessibility is scanned by machine in Chromium and checked by keyboard. Nobody has tried the product with a screen reader.

## Batch 27: Case study, demo and screenshots (2026-12-20)

**Changed**

- The three product screenshots were taken again, and two were added: Changes and Claims. All show the real data.
- The case study says what was added after version 1.0.0 and what it found, with two more mistakes in its table.
- The demo keeps its five minutes. It now follows the current screens, and lists five detours for a longer one.

**Corrected**

| Document said | What is true |
|---|---|
| The whole-process chart's false alarms: 93% the textbook way, 0.8% here (ANALYTICS.md, and the entry for Batch 21 above) | 91.8% and 0.6%, as the product has shown. Recomputed from the data with the same seed. Where the first figures came from is not known. The method and the results did not change |
| CI uses every screen of the finished product (case study) | It uses the main ones. The rest are tested with prepared answers |
| The product has no login (demo) | Sign-in exists, is off, and does not make it safe to expose |

### Tests performed

| Test | Result |
|---|---|
| Every link in the demo, and the figures beside it, against the running product | 10 of 10 |
| `tests/test_claims.py`, with new checks of the feature counts and the pictures | Pass, 15 tests |
| `scripts/check.py` | Pass: 360 tests without the database. 93% coverage of features, models and analytics, where the target applies, and 75% overall |

**Known limitation:** the screenshots are taken by hand, so they will age again when the interface changes.

## Batch 28: Online demo (2026-12-20)

**Implemented:** the whole product at a public address, at no cost and with nothing running anywhere else. Recorded answers for the usual views, and the product's own Python in the visitor's browser for the rest. [HOSTING.md](HOSTING.md) explains it and compares six ways of hosting. The decision is D-017.

**Found on the way**

| Found | Done |
|---|---|
| The browser's older scikit-learn loads the published model without complaint and gives wrong risks, near 49% in place of 4% | The calibration works on log-odds again. Every build compares scores with the real API |
| Python took 45 seconds to start | About 20 to 25: libraries are compiled once when the demo is built, and the one for Parquet is left out |
| Work on a new table began before the table was saved | It begins once the answer has been given |
| Receipts about a signal in Ask led to a page that does not exist, in the product too | They open the signal |

**Unchanged:** every analysis, figure, criterion and published result.

### Tests performed here

| Test | Result |
|---|---|
| 27 questions to the browser's Python against the real API, and ten steps that write | Pass, to one part in a billion |
| Demo in Chromium: every screen from files, a calculation, a saved note after a reload, the virtual factory, the export, a phone, accessibility | 6 passed |

| The public address, in three browsers, with nothing running on this computer | 13 passed. One test failed in each browser: the icon of the tab and the file of the API reference were missing, which the local preview had hidden. Firefox also reported a font cut off by leaving a page. Both are settled, and the tests now fail if a page comes in place of a file |
| Time at the public address, from this computer | Pages 0.2 to 1.2 s. An answer that needs Python 27 s on the first visit, 23 s after |

CI repeats the demo tests from the public data in three browsers, and publishes only what passed.

**Known limitations:** listed in [HOSTING.md](HOSTING.md#limits).

## Batch 29: Documents and handoff (2026-12-20)

**Added**

- [PORTFOLIO_BRIEF.md](PORTFOLIO_BRIEF.md): checked figures, skills with evidence, wording and what must not be claimed, for someone who sees only this repository.
- [CONTRIBUTING.md](../CONTRIBUTING.md): what is protected, how to run and test, and how to extend the project safely. [PROJECT_RULES.md](PROJECT_RULES.md) holds the standing rules.
- [API.md](API.md): every endpoint in one page, written from the code. A test fails if it falls behind.
- The README starts with the demo, what the project shows and its limits, and lists every document.

**Corrected**

| Document | Was | Now |
|---|---|---|
| ARCHITECTURE.md | Left out `plant`, `factory`, four tables and the online demo, and called the API a single scoring endpoint beside stored results | Complete |
| RUNBOOK.md | Told the reader to number a new migration 0002, which exists | The next free number |
| FEATURE_STATUS.md | Said of two features that a part "comes with" a later one, which is long built | Says where it is |
| PROJECT_SPEC.md | Ended at version 1.0.0 | Includes what D-016 and D-017 added |
| TESTING.md | Left out the interface and the demo in its first table, and gave no counts | Both added |

**Checked:** all 570 links in 30 documents, including the section they point to.

**Tidied on the owner's computer:** stopped containers of old rehearsals, an outdated image and this project's build cache. No volume, data, result, model or backup was removed.

### Tidy-up after Batch 29 (2026-12-20)

Settings of personal tools left the repository, because they belong to one computer. What was useful in them stayed: the standing rules are in [PROJECT_RULES.md](PROJECT_RULES.md) and what was learned is in [LESSONS.md](LESSONS.md). The product, its results and its tests did not change.

A co-author line was also removed from older commit messages, which changed every commit id. Files, authors, dates and order are the same. [COMMIT_IDS.md](results/COMMIT_IDS.md) leads from the ids in the stored results to the commits of today.

### Next

1. The four foundations still need what FEATURE_STATUS.md names: L15, L17, X08 and X10.
2. A new release needs the owner's approval.
