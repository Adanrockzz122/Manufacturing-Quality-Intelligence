# Portfolio brief

Everything needed to describe this project in a resume, a portfolio or an interview, without any other context. It is written for the owner, and for an assistant that helps them and can only see this repository.

**Every figure here comes from a stored result.** Tests compare the main ones with those results (`tests/test_claims.py`). Counts of code and tests were taken on 2026-12-20.

## In one look

| | |
|---|---|
| Name | Manufacturing Quality Intelligence |
| One line | Monitors how a production process changes over time, and says how far each finding can be trusted |
| Type | Independent, full-stack data science and web project, for a portfolio |
| Live demo | <https://adanrockzz122.github.io/Manufacturing-Quality-Intelligence/> |
| Code | <https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence> |
| Best pages to read | [Case study](CASE_STUDY.md), [model card](MODEL_CARD.md), [hosting](HOSTING.md) |
| Dates | Built in December 2026. [Version 1.0.0](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/releases/tag/v1.0.0) was released on 2026-12-17. `main` holds much more, not yet released |
| Data | [SECOM](DATA_DICTIONARY.md): real, public semiconductor production data from 2008. 1,567 parts, 590 anonymous signals, 104 failures |
| Status | Finished and working. Four features are foundations with something named still missing ([FEATURE_STATUS.md](FEATURE_STATUS.md)) |

## The story in five sentences

A production line records hundreds of measurements on every part, yet few parts fail and nobody can easily say why. The project set out to predict failures, with the rules for success written down before any result was seen. The best model beat chance in development, but on later production, scored once, it did not: ROC-AUC 0.539 (0.425 to 0.650), where 0.5 is chance. The evidence did support something else: between 147 and 264 of the 590 signals shift in every period, where scattered stretches of production would give about 17 to 31. So the product became a process monitor, and the failed prediction stays in it as a marked experiment with its result beside every score.

**Why this is worth showing:** it is an honest negative result, found by a protocol that could have been avoided or hidden, followed by a product decision based on it.

## Figures that may be quoted

| Figure | Value | Where it comes from |
|---|---|---|
| Final test of the model | ROC-AUC 0.539 (0.425 to 0.650) on the latest 392 parts with 24 failures | [results/selection/holdout.json](results/selection/holdout.json) |
| The same model in development | ROC-AUC within time periods 0.644 (0.581 to 0.708) | [results/selection/calibration.json](results/selection/calibration.json) |
| Signals that shift in a period | 147 to 264 of 590, where about 17 to 31 would be expected | [results/robustness.json](results/robustness.json) |
| Did the signals that differed in failed parts keep differing? | No: average AUC 0.506 (0.440 to 0.576) in later parts | [results/robustness.json](results/robustness.json) |
| Failure rate, before and after about 21 August | 14.5% to 4.4%, with the date anywhere from 5 to 29 August | [ANALYTICS.md](ANALYTICS.md#when-did-it-change) |
| False alarms when watching all signals at once | 0.6% of unseen parts, where the textbook way gave 91.8% | [ANALYTICS.md](ANALYTICS.md#all-signals-at-once) |
| Detection methods compared on planted faults | Six, at equal false alarm rates. None beat the one in use | [results/league.json](results/league.json) |
| Features | 75 proposed: 65 built, 6 on synthetic or user data only, 4 foundations | [FEATURE_STATUS.md](FEATURE_STATUS.md) |
| Screens | 41 in the menu | `frontend/src/app/screens.ts` |
| API | 97 endpoints, described by an OpenAPI contract | [API.md](API.md) |
| Tests | 480 in Python, 119 of components, and browser tests in Chromium, Firefox and WebKit | [TESTING.md](TESTING.md) |
| Own code, without generated files | About 11,600 lines of Python and 18,900 of TypeScript, plus tests | Counted without blank lines |
| Changes | About 40 merged pull requests | GitHub |
| Online demo | No server and no cost. Pages open in about a second; the first calculation takes about 25 seconds | [HOSTING.md](HOSTING.md) |

## Skills, and where each can be seen

| Skill | Evidence |
|---|---|
| Evaluating models honestly | Rules committed before results, a sealed final test, repeated and nested validation, shuffle tests, intervals on every metric: [TESTING.md](TESTING.md#model-evaluation), `src/mqi/models` |
| Machine learning | LightGBM, random forest and logistic regression compared; calibration; rare failures; SHAP: [MODEL_CARD.md](MODEL_CARD.md) |
| Statistics for processes | Control charts, change dating, drift indices, limits that hold on unseen parts, gauge studies, designed experiments: `src/mqi/analytics`, `src/mqi/plant` |
| Back end | FastAPI, PostgreSQL 18, SQLAlchemy, Alembic migrations, histories the database refuses to alter: `src/mqi/api`, `src/mqi/db`, `migrations` |
| Front end | React 19, TypeScript, TanStack, ECharts, an own design system, keyboard use and automated accessibility scans: `frontend/src`, [DESIGN.md](DESIGN.md) |
| Delivery | One Docker command, GitHub Actions on two systems and three browsers, pinned dependencies, a container without root: `deploy`, `.github/workflows` |
| Python in the browser | The product's own API under WebAssembly, compared with the real one at every build: `src/mqi/demo`, [HOSTING.md](HOSTING.md) |
| Judgement and writing | [Decisions](DECISIONS.md) with what was rejected and why, and a [list of mistakes](CASE_STUDY.md#what-went-wrong-on-the-way) with how each was found |

## Resume lines to start from

Pick two or three, and shorten them to fit.

- Built a full-stack process-monitoring application (Python, FastAPI, PostgreSQL, React, TypeScript) on real semiconductor data with 1,567 parts and 590 signals.
- Designed a pre-registered model evaluation with a sealed final test, found that failure prediction did not hold on later production, and repositioned the product around process monitoring, which the evidence supported.
- Developed methods that detect and date process changes, including limits for watching all signals at once that cut false alarms on unseen parts from 91.8% with a textbook chart to 0.6%.
- Deployed a live demo with no server or hosting cost by running the Python back end in the visitor's browser with WebAssembly, checked against the real API in CI at every build.
- Set up CI with about 600 automated Python and component tests, and browser tests in three engines, with accessibility scans.

**A short description for a portfolio card:** *A process-monitoring app on real semiconductor data. It shows when a production line changed, which signals moved, and how far each finding can be trusted, including the honest result that failures could not be predicted.*

**Keywords:** Python, pandas, scikit-learn, LightGBM, SHAP, FastAPI, PostgreSQL, SQLAlchemy, React, TypeScript, ECharts, Docker, GitHub Actions, Playwright, WebAssembly (Pyodide), statistical process control, model evaluation.

## What must not be claimed

| Do not write | Because |
|---|---|
| That the model predicts or prevents failures, or any accuracy figure alone | It did no better than chance on later production. Quote a metric only with its interval |
| That anything here found the cause of a failure | The signals are anonymous, and the data records no causes |
| Aerospace data, or work for Rangsons Aerospace | The data is from a semiconductor line. Rangsons is industry context only, with no involvement |
| Savings, or use by a company | Every amount in the simulator is made up by the user, and nobody uses this in production |
| That the Synthetic parts show a real plant | The virtual factory and simulated lines are invented, for practice |
| A hosted back end, or a number of users | The demo has no server, and no visits are counted |
| That it was tested with a screen reader | Accessibility was scanned by machine and checked by keyboard |

The data's credit belongs wherever its results are shown at length: *McCann, M. & Johnston, A. (2008). SECOM. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. CC BY 4.0.*

**How it was made.** The owner set the goals, the limits and the approvals. Much of the code and text was written with Claude Code, as the commit history says. Describe the owner's part truthfully, and let them say in their own words what they did and can explain.

## For an assistant helping with a resume or portfolio

1. Read this page first. Then read [CASE_STUDY.md](CASE_STUDY.md), and others only if a question needs them.
2. Take figures from the table above, with their intervals. If something is not in this repository, ask the owner. Do not estimate it.
3. Link to the live demo first and the code second.
4. Ask the owner which role the resume is for, and what they did themselves.
5. Writing about the project needs no change to it. If a change is wanted, [CONTRIBUTING.md](../CONTRIBUTING.md) says what is allowed.

## Questions an interviewer may ask

| Question | Short answer | More |
|---|---|---|
| Why show a model that failed? | Because the test was fair, and finding that out before anyone relied on it is the point | [CASE_STUDY.md](CASE_STUDY.md) |
| Why not pick the simpler model that scored higher on the final test? | Choosing by the final test would make it meaningless. That model had failed the criteria set beforehand | [MODEL_CARD.md](MODEL_CARD.md#holdout) |
| What was the hardest trap? | Time. Knowing only when a part was made gives an AUC of 0.64, so anything that drifts looks predictive | [DATA_DICTIONARY.md](DATA_DICTIONARY.md#failures-over-time) |
| How does a Python back end run without a server? | Usual answers are recorded. The rest runs in the browser under Pyodide, with SQLite for PostgreSQL | [HOSTING.md](HOSTING.md) |
| What would you do next? | Get data from a real line with named signals and more failures | [CASE_STUDY.md](CASE_STUDY.md#what-would-come-next) |
