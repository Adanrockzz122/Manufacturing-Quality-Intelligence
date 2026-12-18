# Status of the 75 proposed features

What exists from [the proposal](FEATURE_DISCOVERY_AND_PRODUCT_EVOLUTION.md), and what does not. `tests/test_claims.py` checks that every feature is listed.

| Status | Meaning |
|---|---|
| Built | Works on SECOM as proposed |
| Demonstration | Works, on synthetic or user data only, because SECOM lacks what it needs |
| Foundation | A working part, with something named still missing |
| Planned | Not started |

| ID | Feature | Status | Where, and what is missing |
|---|---|---|---|
| S01 | A usual range without hindsight | Built | Part pages, with a switch to the whole record |
| S02 | Find and browse any part | Built | Parts screen. Ctrl+K for parts comes with M21 |
| S03 | Open a part from its dot | Built | Signals, by click or from the list under the chart |
| S04 | Calendar view of failures | Built | Overview, Rate by: Weeks |
| S05 | Signal family badge | Built | Signals, under the name |
| S06 | Cite this figure | Built | Save menu on every chart and table |
| S07 | Pin and compare signals | Built | Signals, Pin to compare |
| S08 | Step through the largest shifts | Built | Signals, buttons and J and K |
| S09 | Honest time axis | Built | Signals, Across: Part order, with gaps marked |
| S10 | Data quality panel | Built | Data screen |
| S11 | Guided tour | Built | Take the tour, in the side rail |
| S12 | Glossary with worked examples | Built | Glossary screen |
| S13 | One-page period report | Built | Overview, One-page report |
| S14 | Split a shift into readings and measuring | Built | Overview, Signals and Drift map |
| S15 | How much does the threshold matter? | Built | Overview, under the shifts |
| S16 | Download any table | Built | Save menu on every table |
| S17 | Compare saved scenarios | Built | Policy simulator, Compare |
| S18 | Inspections that miss things | Built | Policy simulator, the last three fields |
| S19 | API documentation that works offline | Built | API reference, from About the data |
| S20 | A first start you can watch | Built | Shown by itself during the first start |
| S21 | Sparklines in the signal table | Built | Signals, Median by period |
| S22 | See the other scored periods | Built | Inspection queue, Parts |
| M01 | Onset finder | Built | Changes, and Dated changes on each signal |
| M02 | Control chart workbench | Built | Control charts |
| M03 | Alarm budget | Built | Control charts, under How many false alarms can you live with? |
| M04 | Any period against any other | Built | Compare |
| M05 | Reference manager | Built | Compare, Compared with. Approved stretches can be typed in; saving them comes with M21 |
| M06 | Signal family explorer | Built | Drift map by family, the badge on each signal, and families on each event |
| M07 | Measurement coverage monitor | Built | Changes, What was measured |
| M08 | Compare two parts | Built | Compare parts, also from any part's page |
| M09 | Nearest neighbours | Built | Compare parts, Parts most like |
| M10 | Notes and findings | Built | On every signal, part and event, and Notes |
| M11 | Evidence ledger | Built | Claims |
| M12 | How much data would settle it? | Built | How much data? |
| M13 | Score sandbox | Built | Score sandbox: move a part's readings within where 98% of real readings lie, and watch the score and its reasons. The holdout result stays on the page |
| M14 | How sure is this score? | Built | Rank ranges from 40 refits on development parts, shown in the queue and on Refitting. Missing: checking the ranges, which needs later failures |
| M15 | Failure rate monitor | Built | Changes, When did the failure rate change? |
| M16 | Drift map | Built | Drift map screen |
| M17 | Fool yourself | Built | Fool yourself, on random numbers |
| M18 | Inspection policy explorer | Built | Policy simulator, What decides it: each guess moved to a quarter and four times, and a map of costs showing where each policy wins. Simulated |
| M19 | Alert rules and daily digest | Built | Alert rules, with a digest inside the product. Nothing is sent, and real alerts need live data |
| M20 | Likeness between neighbours | Built | Signals, the Likeness column and each signal's facts |
| M21 | Workspaces and command palette | Built | Ctrl+K for anything, Save this view, and Saved views |
| M22 | Reproduce it here | Built | Claims, Work it out again. LightGBM takes 48 minutes and is left to the command line |
| L01 | Change events | Built | Overview, Changes, and a page for each event |
| L02 | Time machine | Built | Time machine |
| L03 | Multivariate monitor that does not cry wolf | Built | Whole process |
| L04 | Operating states | Built | Changes, Operating states. Two states were found again, others were not |
| L05 | Bring your own data | Built | Other data: a CSV file, mapped and monitored like SECOM. Monitoring only, with no risk scores |
| L06 | Planted fault laboratory | Built | Fault lab. A broken relationship between signals is tested but cannot be planted on the screen |
| L07 | Investigation workbench | Built | Cases. Explanations are people's entries. SECOM has no process knowledge to fill a real one |
| L08 | Detector league | Built | Fault lab, Six methods |
| L09 | Adaptation study | Built | Refitting: never, every block, or recent parts only, on development parts, planned before it ran. No way could be told apart from never refitting |
| L10 | A model that can decline | Built | Queue: parts unlike what their model learned from read Not scored. Missing: enough failures among declined parts to say whether declining helps |
| L11 | Experiment planner | Built | Experiments. Designs checked against published tables. Without real factors, only planning is shown |
| L12 | Measurement system study | Demonstration | Gauge study, checked against the AIAG manual's example. SECOM has no repeated readings |
| L13 | Capability and tolerance view | Demonstration | Capability, on readings and limits that the user gives. SECOM has no limits |
| L14 | Part history and traceability | Demonstration | Other data, What failed parts have in common, on traces such as machines. SECOM has none; simulated lines show it |
| L15 | Live connection | Foundation | A live table that takes parts as they come, and a feeder that plays SECOM or watches a folder. Missing: MQTT and OPC UA adapters |
| L16 | Report studio | Built | Reports. Sections are chosen from a fixed list |
| L17 | People, roles and audit trail | Foundation | Accounts, roles and an unalterable history. Missing: a company's own sign-in (OpenID Connect) and encryption |
| L18 | Measure less, know the same | Built | Measure less. No measuring costs exist, so no saving is shown |
| X01 | The sceptic | Built | Challenge a claim. Verdicts are not filed in the ledger, which lists the project's own claims |
| X02 | Virtual factory | Built | Virtual factory: a simulated process with five hidden conditions, four kinds of fault, and a reveal. Synthetic; resembles no real plant |
| X03 | Quality gym | Built | Quality gym: one hidden fault, 20 tests, confidence scored with the Brier rule, false conclusions counted |
| X04 | Sealed prediction registry | Built | Sealed forecasts: a hash chain the database refuses to alter, and an e-value read at any time. Not run on SECOM. Missing: a second holder of the hashes |
| X05 | Guided experiment loop | Demonstration | Guided experiments on the simulated process only: exact Bayesian updates, the most informative of the user's own corners proposed, a person approving each run. Never connected to real settings |
| X06 | Investigation assistant with receipts | Built | Ask: answers from the product's own analyses with receipts, no language model; asked why, it says records cannot tell. Missing: questions beyond dates, signals, failures and the model |
| X07 | Process landscape | Built | Process landscape: every varying signal by stretches of parts, family order, zoom, keyboard cursor, and the same picture shuffled |
| X08 | Process memory | Foundation | Events, What we know already. Earlier cases keep their signals and decision. Real memory needs years of cases |
| X09 | Causal readiness studio | Built | Causal readiness: back-door paths, an adjustment set from recorded conditions, colliders and mediators, marked as the user's assumptions |
| X10 | Plug-in workshop | Foundation | Methods: plug-ins by entry point, examined on planted faults. Missing: running plug-ins in a separate process, and a catalogue |
| X11 | Fleet view | Demonstration | Fleet, on uploaded or simulated lines. SECOM is one line |
| X12 | Validation dossier | Built | Dossiers for the model and four monitors, gaps first, Markdown download. Claims no standard |
| X13 | Shared learning without shared data | Demonstration | Fleet, What each line could pass on: counts with differential privacy. Missing: partners, and federated estimation |
