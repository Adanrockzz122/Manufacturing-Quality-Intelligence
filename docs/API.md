# API

<!-- Written by `uv run python -m mqi.api openapi`. Change the routes, not this file. -->

97 endpoints, all under `/api`. The full contract, with every field and limit, is in [openapi.json](openapi.json), and the product shows it at `/reference`.

- **Where it answers:** on `localhost` only. The [online demo](HOSTING.md) has no server: the same code answers inside the visitor's browser.
- **Errors:** always `{"error": {"code", "message", "details"}}`.
- **Risk scores** come with a caution that carries the holdout result.
- **Limits:** sizes of pages and requests, and how often it computes.

## Assistant

| Method | Address | What it gives |
|---|---|---|
| POST | `/api/ask` | Answer a question with the product's own results, each with its source |

## Changes

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/events` | Dates around which more signals changed than chance would gather |
| GET | `/api/events/{event}` | One event, with the signals that changed around it |
| GET | `/api/onsets` | When each signal changed, in its readings and in how often it was measured |
| GET | `/api/onsets/{signal}` | When one signal changed |
| GET | `/api/failure-monitor` | The failure rate part by part, when it changed, and when an alarm would have rung |

## Comparing

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/pairs/{first}` | Two parts signal by signal, or one part and the passed parts of its period |
| GET | `/api/parts/{part_id}/neighbours` | The parts most like this one, from around the same time, by one signal per family |
| GET | `/api/events/{event}/similar` | Earlier events and cases that involved the same signals, most alike first |

## Dossier

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/dossier/{subject}` | Everything known about one model or monitor, with what is missing first |

## Evidence

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/adaptation` | Would refitting have coped better with the changing process? Development parts only |
| GET | `/api/uncertainty` | Where each holdout part would rank had the model been fitted on other development parts |
| GET | `/api/decline` | Scored parts that are unlike anything their model learned from |
| GET | `/api/ranges` | Where most readings of these signals lie, to keep a what-if within the real world |
| GET | `/api/ledger` | Every claim the project made, with its test and whether it held |
| POST | `/api/challenge` | Ask a claim the questions that most false findings fail |
| GET | `/api/power` | How many failures would settle whether parts can be ranked this well |
| GET | `/api/lesson` | Classic mistakes on random numbers, and what each safeguard does about them |
| GET | `/api/league` | Which method finds planted changes, at the same false alarm rate |
| GET | `/api/fault/{signal}` | Plant one change in a real signal, and see whether and where it is found |
| GET | `/api/whole-process` | All families of signals watched at once, with limits checked on unseen parts |
| GET | `/api/reproductions` | Published results that can be worked out again here, and how that went |
| POST | `/api/reproductions/{name}` | Work one published result out again |

## Factory

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/factory/runs` | Runs and rounds, newest first |
| POST | `/api/factory/runs` | Run the virtual factory with the faults chosen, and monitor it like any other table |
| POST | `/api/factory/runs/{run_id}/reveal` | What was really wrong |
| POST | `/api/gym/rounds` | A simulated process with one hidden fault, and a budget of tests to find it |
| GET | `/api/gym/rounds/{round_id}` | A round, with the tests spent so far |
| POST | `/api/gym/rounds/{round_id}/tests` | Spend one test |
| POST | `/api/gym/rounds/{round_id}/answer` | Give an answer, once, and see the truth and the score |
| GET | `/api/gym/rounds/{round_id}/answer` | The score and the truth of a round that has been answered |
| POST | `/api/loop/step` | What is believed, three trials worth running next, and whether to stop |
| POST | `/api/loop/trial` | Run one trial on the simulated process |
| GET | `/api/loop/truth` | The hidden effects from low to high, main effects only, to compare at the end |
| GET | `/api/forecasts` | Sealed forecasts in order, whether the chain is intact, and the evidence so far |
| POST | `/api/forecasts` | Seal a forecast before its outcome exists |
| POST | `/api/forecasts/{forecast_id}/outcome` | Record what happened, once |

## Model

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/model` | The chosen model, its published results, and how its scores held up |
| POST | `/api/score` | Score one part from its measurements, with the same steps used in training |

## Monitoring

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/landscape` | The whole record as one surface, or the same picture with the parts shuffled |
| GET | `/api/control-chart/{signal}` | One signal as a control chart, with limits learned from the parts `first` to `last` |
| GET | `/api/alarm-budget` | How strict the limits must be for a number of false alarms a day, and what that costs |
| GET | `/api/compare` | Compare any stretch of parts with a reference: everything before it, as many parts just before it, a window of a chosen length just before it, or any other stretch |
| GET | `/api/replay` | The moments at which the record can be seen as it stood then |
| GET | `/api/replay/{parts}` | What was known once this many parts had been measured |
| POST | `/api/alerts` | When a rule would have alerted, and how often it would have without any lasting change |

## Parts

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/parts` | The inspection queue, riskiest first, for the parts scored by one model |
| GET | `/api/parts/export` | The parts an inspection policy would pick, as CSV with the credit and the caution |
| GET | `/api/parts/{part_id}` | One part: its score, the reasons for it, and how far each signal is from usual |
| GET | `/api/all-parts` | Every part, scored or not |
| GET | `/api/capacity/{scored_by}` | Failures found for each number of inspections, for one group of scored parts |

## People

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/me` | Whether sign-in is on, and who is signed in |
| POST | `/api/sign-in` | Start a session of twelve hours |
| POST | `/api/sign-out` | End the session on the server as well as in the browser |

## Plant

| Method | Address | What it gives |
|---|---|---|
| POST | `/api/datasets/preview` | What the columns of a table look like, before anything is kept |
| GET | `/api/datasets` | Every table kept here, newest first |
| POST | `/api/datasets` | Keep a table, and start working out its monitoring |
| POST | `/api/datasets/simulated` | Made-up lines that share one change, for the screens that need several lines |
| POST | `/api/datasets/live` | A table that grows as parts arrive |
| POST | `/api/datasets/{dataset}/parts` | Parts as they are made |
| GET | `/api/datasets/{dataset}` | One table, with its monitoring once that is worked out |
| DELETE | `/api/datasets/{dataset}` | Delete a table for good |
| POST | `/api/datasets/{dataset}/again` | Work the monitoring out again, for example after the product was restarted |
| GET | `/api/datasets/{dataset}/signals/{signal}` | Every reading of one signal, in time order |
| GET | `/api/fleet` | Every line with results, side by side, and what each could share in private |
| POST | `/api/experiments/plan` | A run sheet in random order, and what the design can and cannot separate |
| POST | `/api/experiments/effects` | What each factor did, from the responses of a finished trial |
| POST | `/api/gauge-study` | How much of the spread is the measuring, from a crossed study |
| POST | `/api/capability` | Room between the process and the limits you give |
| GET | `/api/reduction` | How many signals could be dropped, and what would be lost |
| POST | `/api/causal-readiness` | What would be needed to support a suspected cause, if the diagram drawn is right |
| GET | `/api/methods` | Every method that can judge a shift, built in or added, and how each was examined |
| POST | `/api/methods/{name}/exam` | Plant faults in real signals and see how often this method finds them |

## Policy

| Method | Address | What it gives |
|---|---|---|
| POST | `/api/simulate` | Simulate an inspection policy, using what the model really found on the holdout |
| POST | `/api/simulate/explore` | Which assumption decides whether the policy pays, and where each policy wins |
| GET | `/api/scenarios` | Saved assumptions, newest first |
| POST | `/api/scenarios` | Save a set of assumptions under a name that is not taken |
| DELETE | `/api/scenarios/{scenario_id}` | Remove a saved scenario |

## Results

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/overview` | Failure rates and shifts through time, and the signals that differed in failed parts |
| GET | `/api/drift` | How many signals moved away from everything before, period by period |
| GET | `/api/periods/{period}/shifts` | How far every signal moved in one period, in file order |
| GET | `/api/drift-map` | Every signal in every period at once |
| GET | `/api/data-quality` | What was checked before anything else was worked out, and what stood out |

## Signals

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/signals` | Signals, sorted by name or by strength |
| GET | `/api/signals/{signal}` | One signal through time, with every measurement |
| GET | `/api/families` | Signals that move together |

## Status

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/health` | The service is running |
| GET | `/api/ready` | The service can reach a database that holds results |
| GET | `/api/about` | The version, the data and the credit behind every figure |
| GET | `/api/progress` | How far the first start has come |

## Workbench

| Method | Address | What it gives |
|---|---|---|
| GET | `/api/records` | Everything written down that matches, latest change first |
| POST | `/api/records` | Write something down |
| GET | `/api/records/{record_id}` | One note, case, workspace, stretch or edition |
| PUT | `/api/records/{record_id}` | Change it, unless someone else has changed it since it was read |
| DELETE | `/api/records/{record_id}` | Take it out of every list |
| GET | `/api/records/{record_id}/history` | Every change, latest first |
| POST | `/api/editions` | Fix a report as it is now, and say what differs from the one before it |
