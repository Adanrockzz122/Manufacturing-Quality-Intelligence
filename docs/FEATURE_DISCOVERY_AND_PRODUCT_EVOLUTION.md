# Feature discovery and product evolution

Status: **proposal only**. Nothing here is approved or built. Written against v1.0.0, at commit `623324c`, on 2026-12-17.

## Executive summary

v1.0.0 is a careful, finished study of one dataset, with a good interface. Its strongest asset is how it checks its own claims. Its main weakness is that it **describes** well but does not yet help anyone **investigate**, **decide** or **remember**.

This document proposes 75 features: 22 small, 22 medium, 18 large and 13 level-breaking. SECOM supports 53 of them fully and 13 in part. 6 need other data, and 3 do not depend on data at all.

**The recommendation in four steps:**

1. **Make change the subject.** Say when signals changed, whether readings or measuring changed, and which changes belong together ([S14](#s14-split-a-shift-into-readings-and-measuring), [M01](#m01-onset-finder), [L01](#l01-change-events)).
2. **Make time honest everywhere.** Let the whole product run as if it were still 2008 ([S01](#s01-a-usual-range-without-hindsight), [L02](#l02-time-machine)).
3. **Put the scepticism on screen.** Show every claim with its test, then let users challenge any claim ([M11](#m11-evidence-ledger), [X01](#x01-the-sceptic)).
4. **Then open it to other data** ([L05](#l05-bring-your-own-data)), real or simulated ([X02](#x02-virtual-factory)).

None of these depends on predicting failures. That is deliberate: SECOM cannot confirm a predictor any more, and better data is the only cure.

## How the project was inspected

| Area | What was done |
|---|---|
| Analytics, features, models, explanations | Read the main modules, including how every number on screen is produced |
| API, database, loading, start-up | Read every route, the tables and the migrations |
| Interface | Read the main code of all six screens, the shell, the signal strip and the signal table |
| Documents, decisions, stored results | Read for scope, findings and limits |
| Tests, CI, Docker | Read the workflow, the container setup and the names of the tests. The test suites were not run again |
| The running product | Opened every screen and the gallery, with one screen at phone size and others at desktop size |
| Feasibility | Ran quick, rough calculations on SECOM, **without reading the pass or fail column** |

The calculations are called *probes* below. They show whether an idea is worth trying. They are not findings, have not been corrected for chance, and must not be quoted as results.

## What the product can do today

| Capability | State | Assessment |
|---|---|---|
| Data intake | One verified download, strict validation | Excellent, for one file format |
| Shifts through time | 590 signals, eight fixed periods, one method, one reference | Strong and well tested. Coarse in time |
| Expected shifts | Compared with scattered stretches of the same timeline | Rare and valuable |
| Differences in failed parts | Compared within periods, with the failed follow-up beside them | Honest |
| Part fingerprint | Strip of 590 ticks, and the furthest signals | Distinctive. Hard to reach for most parts |
| Risk scores, explanations, model page | Marked experimental, always beside the holdout result | Exemplary caution |
| Policy simulator | User's own costs, random inspection beside the model | Sound, but simple |
| Memory of decisions | Saved simulator scenarios only | Missing |
| Interface | Own design, dark mode, keyboard use, shareable addresses, tables behind charts | Premium in feel |
| Reproducibility and delivery | Pinned, rebuilt from a published record, one Docker command | Excellent |

### Already there, so not proposed

Shift detection, data tables behind charts, shareable filters, signal search, SHAP explanations, calibration, capacity curves, precision and recall, saved scenarios, CSV export of the queue, model drift by window, and a scoring endpoint. Where a proposal extends one of these, its "Today" line says so.

### Found during the inspection

These are gaps in v1.0.0. None was changed.

| Finding | Where | Proposal |
|---|---|---|
| "Usual" on a part's page is worked out from the whole record, including later parts | `analytics/trends.py` | [S01](#s01-a-usual-range-without-hindsight) |
| 1,175 of 1,567 parts cannot be reached by clicking | Queue lists the holdout only | [S02](#s02-find-and-browse-any-part) |
| Weekly failure rates are sent to the Overview and never shown | `api/app.py`, `Overview.tsx` | [S04](#s04-calendar-view-of-failures) |
| Two scored windows are stored, and the queue never offers them | `scored_by` | [S22](#s22-see-the-other-scored-periods) |
| The scoring endpoint has no screen | `POST /api/score` | [M13](#m13-score-sandbox) |
| The validation report reaches only the terminal | `data/validate.py` | [S10](#s10-data-quality-panel) |
| The API documentation page needs the internet | `api/guard.py` | [S19](#s19-api-documentation-that-works-offline) |
| During the first start, the address does not answer | `deploy/product.yaml` | [S20](#s20-a-first-start-you-can-watch) |

## Gaps and opportunities

1. **Change has no date.** Eight equal periods answer "which fortnight?", not "when?".
2. **Counts repeat themselves.** 474 varying signals behave like about 306 groups. A count of shifted signals overstates how much happened.
3. **"Shifted" mixes two things:** different readings, and different measuring.
4. **There is one reference.** Comparing with everything before cannot separate a new change from an old one.
5. **Signals are judged alone.** Unusual combinations are invisible. The textbook remedy fails here, which is an opportunity ([L03](#l03-multivariate-monitor-that-does-not-cry-wolf)).
6. **Monitoring has no measured performance.** Nobody knows which changes it would miss ([L06](#l06-planted-fault-laboratory)).
7. **The best work is hidden.** Checks that overturned a claim sit in documents, not in the product.
8. **Nothing is remembered.** No notes, cases or outcomes.
9. **SECOM is built in.** 590 signals and eight periods are written into the code, the database and the interface.

### What the probes suggest

| Question | Rough answer | Meaning |
|---|---|---|
| Do signals change at dates that can be found? | 294 of 470 had a pronounced best date. One stretch of 40 parts, near 3 September, held 35 of them | Dated events look feasible |
| Does measuring change in blocks? | 36 distinct missing patterns, with 13 clear switches | Coverage deserves its own view |
| Are neighbouring parts alike? | Median likeness 0.11, above 0.2 for 21% of signals | Textbook control limits would alarm too often |
| How many alarms would simple limits raise? | 10 to 20 signals beyond three spreads on a typical part | An alarm budget is essential |
| Does textbook multivariate monitoring work? | Its residual chart flagged 100% of unseen parts, even from the stretch it was fitted on | With more signals than parts, limits must be set on unseen parts |
| How much data would confirm a weak predictor? | About 72 failures for an AUC of 0.60, or 284 for 0.55, for an 80% chance of success | The holdout had 24 |

## How to read the catalogue

| Term | Meaning |
|---|---|
| **Small** | One screen or endpoint, with at most one small table |
| **Medium** | A new view or method, with its own tests |
| **Large** | A module across analysis, storage and interface |
| **Very Large** | Several large features, or a new kind of product |
| **SECOM: Yes / Partly / No** | Whether it can be meaningfully built and shown on today's data |
| **Value: Core** | Changes what the product is able to answer |
| **Value: Strong / Useful / Polish** | A clear improvement / a convenience / mostly finish |

Text in quotation marks shows how a screen might read. Its dates and figures are illustrations, not results.

Some ideas need a decision before any work, because they touch [D-014](DECISIONS.md), the evaluation, the architecture or cost. Their "Needs first" line says "your approval".

## Small but excellent

| ID | Feature | SECOM | Value |
|---|---|---|---|
| [S01](#s01-a-usual-range-without-hindsight) | A usual range without hindsight | Yes | Core |
| [S02](#s02-find-and-browse-any-part) | Find and browse any part | Yes | Strong |
| [S03](#s03-open-a-part-from-its-dot) | Open a part from its dot | Yes | Strong |
| [S04](#s04-calendar-view-of-failures) | Calendar view of failures | Yes | Useful |
| [S05](#s05-signal-family-badge) | Signal family badge | Yes | Strong |
| [S06](#s06-cite-this-figure) | Cite this figure | Yes | Strong |
| [S07](#s07-pin-and-compare-signals) | Pin and compare signals | Yes | Useful |
| [S08](#s08-step-through-the-largest-shifts) | Step through the largest shifts | Yes | Useful |
| [S09](#s09-honest-time-axis) | Honest time axis | Yes | Useful |
| [S10](#s10-data-quality-panel) | Data quality panel | Yes | Strong |
| [S11](#s11-guided-tour) | Guided tour | Yes | Useful |
| [S12](#s12-glossary-with-worked-examples) | Glossary with worked examples | Yes | Useful |
| [S13](#s13-one-page-period-report) | One-page period report | Yes | Strong |
| [S14](#s14-split-a-shift-into-readings-and-measuring) | Split a shift into readings and measuring | Yes | Core |
| [S15](#s15-how-much-does-the-threshold-matter) | How much does the threshold matter? | Yes | Useful |
| [S16](#s16-download-any-table) | Download any table | Yes | Useful |
| [S17](#s17-compare-saved-scenarios) | Compare saved scenarios | Yes | Useful |
| [S18](#s18-inspections-that-miss-things) | Inspections that miss things | Yes | Strong |
| [S19](#s19-api-documentation-that-works-offline) | API documentation that works offline | No data needed | Polish |
| [S20](#s20-a-first-start-you-can-watch) | A first start you can watch | No data needed | Strong |
| [S21](#s21-sparklines-in-the-signal-table) | Sparklines in the signal table | Yes | Useful |
| [S22](#s22-see-the-other-scored-periods) | See the other scored periods | Yes | Useful |

### S01 A usual range without hindsight

**Complexity: Small** · SECOM: Yes · Value: Core

- **What it does:** Judges each part only against parts made before it, with a switch to today's whole-history view.
- **Why it is valuable:** A part from July is compared with a "usual" range that includes October. An engineer in July could not have known that range.
- **What the user sees:** On a part's page, a control reads "Usual as known on 7 Oct" or "Usual over the whole record". The strip redraws and says which is in use.
- **Today:** `signal_summary` computes one usual level and spread from all 1,567 parts, and every part page uses it.
- **Approach:** Store the level and spread for each signal and period, from earlier parts only. One new table and one API parameter.
- **Needs first:** None. Early parts need a "not enough history" state.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It removes a quiet look-ahead from a product that otherwise avoids one.
- **Risks:** Early baselines are noisy. "Passed" is known only after testing, so a live version must allow for that delay.

### S02 Find and browse any part

**Complexity: Small** · SECOM: Yes · Value: Strong

- **What it does:** Lists all 1,567 parts, with filters for date, period, result and how unusual they were, and adds parts to Ctrl+K.
- **Why it is valuable:** Every part has a page, but only the 392 holdout parts can be reached by clicking.
- **What the user sees:** Typing 1400 in Ctrl+K offers "Part 1400". A Parts screen under Monitoring lists the rest.
- **Today:** The queue shows the holdout only, and Ctrl+K finds signals only. Any other part needs a typed address.
- **Approach:** A paged endpoint over `part`, reusing the table component and the address-based filters.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It also gives the part page a home outside the Experimental group, where its measurements do not belong.
- **Risks:** Sorting by "most unusual" can be mistaken for risk. Keep the existing sentence that most unusual parts passed.

### S03 Open a part from its dot

**Complexity: Small** · SECOM: Yes · Value: Strong

- **What it does:** Makes each dot in the signal chart open its part on click, or from the keyboard.
- **Why it is valuable:** The natural next step from an outlier is to look at that part. Now its number has to be typed into the address.
- **What the user sees:** Clicking a dot opens the part, with that signal already selected on its strip.
- **Today:** Hovering over a dot names it, but clicking does nothing. The two Overview charts do accept clicks.
- **Approach:** The chart component already has `onPick`. It needs a nearest-point lookup and a keyboard route.
- **Needs first:** None. [S02](#s02-find-and-browse-any-part) makes it better.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It joins two screens that are now separate.
- **Risks:** Dots crowd together, so a click can open a neighbour. Show which part is about to open.

### S04 Calendar view of failures

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Shows failures by calendar week as well as by the eight equal-sized periods.
- **Why it is valuable:** People remember weeks, not "period 5". Weeks also show how few parts some estimates rest on.
- **What the user sees:** A switch above the first chart: Periods or Weeks. Weeks with few parts have visibly wide intervals.
- **Today:** The API already returns every week with its interval, and no screen uses it.
- **Approach:** A chart option only. No backend work.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine but modest.
- **Risks:** Weeks hold between 13 and 208 parts, so the points must not look equally reliable.

### S05 Signal family badge

**Complexity: Small** · SECOM: Yes · Value: Strong

- **What it does:** Says on each signal's page which others move with it.
- **Why it is valuable:** S206, S342 and S478 are close to one signal. Seeing three findings where there is one overstates the evidence.
- **What the user sees:** Under the title: "Moves with S342 and S478". Each name opens that signal.
- **Today:** `correlated_groups` exists in the analytics code, but no screen shows its result.
- **Approach:** Store group membership at build time, at the 0.95 limit the project already uses.
- **Needs first:** None.
- **With SECOM:** Fully. The 474 signals that vary fall into about 306 groups.
- **Real improvement?:** Genuine. It is the cheapest fix for double counting.
- **Risks:** Groups formed over the whole record may not hold in every period. Linking pair by pair can also chain unlike signals together.

### S06 Cite this figure

**Complexity: Small** · SECOM: Yes · Value: Strong

- **What it does:** Copies any figure with its interval, sample size, data fingerprint and code version, and exports charts as images with the same footer.
- **Why it is valuable:** Figures leave the product through slides. The caveats should travel with them.
- **What the user sees:** "Copy with evidence" beside each chart gives a sentence, a table or an image. The SECOM credit is always on it.
- **Today:** Only the queue's CSV carries its caution. Charts cannot be exported.
- **Approach:** ECharts image export, the clipboard, and the commit and checksum already stored in `model_run`.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It extends the product's honesty beyond its own screens.
- **Risks:** Anyone can still crop an image.

### S07 Pin and compare signals

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Keeps up to four signals on screen, on one shared time axis.
- **Why it is valuable:** Judging whether two signals moved together now means remembering one while loading the other.
- **What the user sees:** A pin on each signal. Pinned ones stack as small charts, with one crosshair through all of them.
- **Today:** One signal at a time.
- **Approach:** A list of names in the address, the existing endpoint, and linked ECharts instances.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine for daily use.
- **Risks:** The eye finds patterns in any four lines. Do not print a correlation without its uncertainty.

### S08 Step through the largest shifts

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Adds next and previous keys on a signal, in the order of the current list.
- **Why it is valuable:** Reviewing the ten largest shifts takes a return trip for each one.
- **What the user sees:** "3 of 264 shifted" with arrows, and J and K as in the queue.
- **Today:** The queue has J and K. Signals do not.
- **Approach:** The list and its order are already in the address. Interface only.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine convenience.
- **Risks:** Keys must not clash with the strip's arrow keys or with typing.

### S09 Honest time axis

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Switches charts between calendar time and part order, and marks the seven gaps of more than a day.
- **Why it is valuable:** Parts arrive unevenly. Calendar time squeezes busy days, and part order hides stoppages.
- **What the user sees:** A small switch on time charts, with thin bands labelled "no parts for 49 hours".
- **Today:** Calendar time only. The gaps are found during validation and never shown.
- **Approach:** The gap list from `validate`, a category axis, and a chart mark area.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. A gap is a natural place to look for a restart.
- **Risks:** The files do not say why a gap happened, so the label must not call it a stoppage.

### S10 Data quality panel

**Complexity: Small** · SECOM: Yes · Value: Strong

- **What it does:** Puts the validation report on a screen: what was checked, what passed, and the four standing warnings.
- **Why it is valuable:** Trust in every other screen starts here, and the checks are already written.
- **What the user sees:** A Data page shows the 116 constant signals, 28 mostly empty ones, 7 gaps and 3 sparse parts, each leading to the items concerned.
- **Today:** Validation prints to a terminal. A user of the product never sees it.
- **Approach:** Save the existing report as JSON at build time and serve it.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It shows good work that is now invisible.
- **Risks:** A warning about an anonymous signal may be normal. The wording must say so.

### S11 Guided tour

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Walks a visitor through the five-minute demo inside the product.
- **Why it is valuable:** A reviewer who opens the product alone meets it without the story.
- **What the user sees:** "Take the tour" opens each screen in turn with a short note, and can be left at any point.
- **Today:** The demo is a document with links.
- **Approach:** Steps as data beside the routes, in a panel that does not block the page.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Mostly presentation, but with high value for a portfolio.
- **Risks:** Tours annoy regular users, so never start it unasked. Test its figures as `test_claims.py` does.

### S12 Glossary with worked examples

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Explains each term in one place, with a small example from the data.
- **Why it is valuable:** A quality engineer may not know the stability index, and a data scientist may not know "escape".
- **What the user sees:** Any underlined term opens a side panel: meaning, how to read it, and a picture using real values.
- **Today:** One-sentence tooltips on some terms.
- **Approach:** Static content in the existing dialog. Examples reuse the chart options.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine for new users, cosmetic for experts.
- **Risks:** More text to keep true. Tie examples to stored values.

### S13 One-page period report

**Complexity: Small** · SECOM: Yes · Value: Strong

- **What it does:** Prints a period as one page: failure rate, shifts, what was expected anyway, and limits.
- **Why it is valuable:** A shift meeting wants a page, not a tour of screens.
- **What the user sees:** "Print this period" gives a clean A4 sheet with the credit and the date it was made.
- **Today:** There is no print layout beyond a tested "Simulated" label.
- **Approach:** A print route with its own stylesheet. The browser makes the PDF, so the server needs nothing new.
- **Needs first:** None. [S06](#s06-cite-this-figure) would share its footer.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It is likely to be an early request from any plant.
- **Risks:** A page travels without its context, so limits belong in the body, not a footnote.

### S14 Split a shift into readings and measuring

**Complexity: Small** · SECOM: Yes · Value: Core

- **What it does:** Says for each shift whether the readings changed, how often it was measured changed, or both.
- **Why it is valuable:** In period 8 most of the largest shifts are signals going from 73% missing to 8%. That is a different problem for a different person.
- **What the user sees:** Each shift carries a label: "Readings", "Measuring" or "Both". The strip can show either one alone.
- **Today:** The Overview gives a combined count and two columns of missing shares. The separate test in `robustness.py` gives totals only.
- **Approach:** The index is a sum over bins, so its missing bin can be separated. Test the readings on their own as well, and store both.
- **Needs first:** None.
- **With SECOM:** Fully. 139 to 204 signals per period shift in their readings alone.
- **Real improvement?:** Genuine. It gives the largest gain in meaning for the least work in this list.
- **Risks:** The test on readings alone needs its own correction for testing many signals.

### S15 How much does the threshold matter?

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Shows how many signals would count as shifted at other limits.
- **Why it is valuable:** The limit of 0.2 is a convention. A reader should see whether the story depends on it.
- **What the user sees:** A small curve beside the count: signals above each limit from 0.05 to 1, with today's marked.
- **Today:** One fixed constant, `MATERIAL_SHIFT`.
- **Approach:** Worked out in the browser from the indices already sent.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It answers the first question a statistician asks.
- **Risks:** A slider invites choosing the answer. Show a curve, and leave the headline alone.

### S16 Download any table

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Adds a CSV download, with credit lines, to every table.
- **Why it is valuable:** Engineers check things in their own tools. Retyping numbers costs trust.
- **What the user sees:** A download button on each table gives what is on screen, filters included.
- **Today:** Only the inspection queue can be exported.
- **Approach:** One helper that writes the same comment lines as the existing export.
- **Needs first:** None.
- **With SECOM:** Fully. The licence allows it with credit.
- **Real improvement?:** Genuine convenience.
- **Risks:** Text that users typed can act as a formula in a spreadsheet. Escape it once notes ([M10](#m10-notes-and-findings)) exist.

### S17 Compare saved scenarios

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Sets two to four saved policies side by side, with their results.
- **Why it is valuable:** A decision compares options. Saved scenarios can only be opened one at a time.
- **What the user sees:** Tick scenarios to see a table and one chart, with each policy's range and its random-inspection twin.
- **Today:** The list shows each scenario's assumptions and no results.
- **Approach:** The existing simulation endpoint, called once for each.
- **Needs first:** None.
- **With SECOM:** Fully. Costs remain the user's own.
- **Real improvement?:** Genuine for the simulator.
- **Risks:** Ranges overlap heavily here. The view must say when options cannot be told apart.

### S18 Inspections that miss things

**Complexity: Small** · SECOM: Yes · Value: Strong

- **What it does:** Adds the chance that an inspection catches a failure, and the cost of a false alarm.
- **Why it is valuable:** The simulator itself says that perfect inspection is a generous assumption.
- **What the user sees:** Two more fields, with no defaults. The break-even point moves as they change.
- **Today:** Inspection catches every failure it looks at.
- **Approach:** A multiplier on the share found and one more cost term, in both the Python and TypeScript versions.
- **Needs first:** None.
- **With SECOM:** Fully, as user input. SECOM cannot supply the values.
- **Real improvement?:** Genuine. It removes the simulator's largest stated simplification.
- **Risks:** More fields make it easier to tune an answer. Give random inspection the same miss rate.

### S19 API documentation that works offline

**Complexity: Small** · SECOM: No data needed · Value: Polish

- **What it does:** Serves the API documentation page from the product itself.
- **Why it is valuable:** The product runs on one computer, but this page loads its viewer from a public address.
- **What the user sees:** `/api/docs` opens without an internet connection.
- **Today:** It depends on a content network, and needs a looser security policy than every other page.
- **Approach:** Ship the viewer's files in the image and drop the exception in `guard.py`.
- **Needs first:** None.
- **With SECOM:** Does not depend on the data.
- **Real improvement?:** Small but genuine. It removes the one exception in the security policy.
- **Risks:** One more bundled file to keep patched.

### S20 A first start you can watch

**Complexity: Small** · SECOM: No data needed · Value: Strong

- **What it does:** Shows a progress page in the browser while the first start runs.
- **Why it is valuable:** The first start takes three to ten minutes, and the address does not answer until it ends.
- **What the user sees:** Opening the address shows "3 of 5: Scoring and explaining parts", then turns into the product.
- **Today:** Progress is visible only in the container's log.
- **Approach:** Start the app at once, and let the setup step write its stage where the app can read it.
- **Needs first:** A change to the Docker start order.
- **With SECOM:** Does not depend on the data.
- **Real improvement?:** Genuine. It is the first impression for anyone who tries the project.
- **Risks:** The app must never show half-loaded results, so the readiness check has to stay strict.

### S21 Sparklines in the signal table

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Draws each signal's median per period as a tiny line in its row.
- **Why it is valuable:** The table says how far a signal moved, not how: a step, a slope or a return.
- **What the user sees:** 590 rows can be scanned for shape.
- **Today:** Numbers only.
- **Approach:** One canvas for each visible row, from `signal_period`. Fifty rows at a time keeps it fast.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It makes the table a place to discover things.
- **Risks:** This page was slow before and was fixed by measuring. Measure again in Firefox and WebKit.

### S22 See the other scored periods

**Complexity: Small** · SECOM: Yes · Value: Useful

- **What it does:** Lets the queue show the two later development windows as well as the holdout.
- **Why it is valuable:** One window is one draw of luck. Three show how unstable the ranking was.
- **What the user sees:** A choice above the queue: first later window, second later window, holdout.
- **Today:** Scores for all three are stored, and the API accepts `scored_by`. The screen never offers it.
- **Approach:** A selector and one address field. The analytics build already makes all three capacity curves, but they are not loaded.
- **Needs first:** None.
- **With SECOM:** Fully. The two windows hold 11 failures each.
- **Real improvement?:** Genuine. It shows more of the evidence.
- **Risks:** One window looks better (AUC 0.668). Show all three intervals together, so that nobody picks one.

## Medium features

| ID | Feature | SECOM | Value |
|---|---|---|---|
| [M01](#m01-onset-finder) | Onset finder | Yes | Core |
| [M02](#m02-control-chart-workbench) | Control chart workbench | Yes | Strong |
| [M03](#m03-alarm-budget) | Alarm budget | Yes | Core |
| [M04](#m04-any-period-against-any-other) | Any period against any other | Yes | Strong |
| [M05](#m05-reference-manager) | Reference manager | Yes | Core |
| [M06](#m06-signal-family-explorer) | Signal family explorer | Yes | Strong |
| [M07](#m07-measurement-coverage-monitor) | Measurement coverage monitor | Yes | Strong |
| [M08](#m08-compare-two-parts) | Compare two parts | Yes | Strong |
| [M09](#m09-nearest-neighbours) | Nearest neighbours | Yes | Useful |
| [M10](#m10-notes-and-findings) | Notes and findings | Yes | Core |
| [M11](#m11-evidence-ledger) | Evidence ledger | Yes | Core |
| [M12](#m12-how-much-data-would-settle-it) | How much data would settle it? | Yes | Core |
| [M13](#m13-score-sandbox) | Score sandbox | Yes | Useful |
| [M14](#m14-how-sure-is-this-score) | How sure is this score? | Partly | Strong |
| [M15](#m15-failure-rate-monitor) | Failure rate monitor | Yes | Strong |
| [M16](#m16-drift-map) | Drift map | Yes | Strong |
| [M17](#m17-fool-yourself) | Fool yourself | Yes | Core |
| [M18](#m18-inspection-policy-explorer) | Inspection policy explorer | Yes | Strong |
| [M19](#m19-alert-rules-and-daily-digest) | Alert rules and daily digest | Partly | Useful |
| [M20](#m20-likeness-between-neighbours) | Likeness between neighbours | Yes | Useful |
| [M21](#m21-workspaces-and-command-palette) | Workspaces and command palette | Yes | Useful |
| [M22](#m22-reproduce-it-here) | Reproduce it here | Yes | Strong |

### M01 Onset finder

**Complexity: Medium** · SECOM: Yes · Value: Core

- **What it does:** Estimates when each signal changed, with a range of uncertainty.
- **Why it is valuable:** "Shifted in period 5" covers more than a week. An engineer needs a date to compare with a maintenance log.
- **What the user sees:** A band on each signal's chart: "changed around 3 Sept, give or take 10 parts". The Overview lists onsets by date.
- **Today:** Eight equal periods, each compared with everything before it.
- **Approach:** Rank-based change-point detection, with block resampling for the range, tested on planted changes.
- **Needs first:** [S14](#s14-split-a-shift-into-readings-and-measuring), so that changes in measuring are dated separately.
- **With SECOM:** Fully. In a rough probe, 294 of 470 signals had a pronounced best single change date.
- **Real improvement?:** Genuine. Half of the larger ideas stand on it.
- **Risks:** Every series has a "best" change date. Report one only where it beats resampled stretches, and say "gradual" when a step does not fit.

### M02 Control chart workbench

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Adds the charts quality engineers already use: individuals and moving range, EWMA and CUSUM, with run rules.
- **Why it is valuable:** Control charts are the common language of process quality. A quality engineer will notice their absence first.
- **What the user sees:** On a signal, choose a chart, a reference stretch and rules. Alarms are marked with the rule that fired.
- **Today:** The product has no control limits, no reference stretch and no run rules.
- **Approach:** Own implementation in NumPy, checked against published worked examples, with limits that allow for neighbouring parts being alike.
- **Needs first:** [M05](#m05-reference-manager), for the reference stretch.
- **With SECOM:** Fully. Parts are individuals, so subgroup charts would need an invented grouping and are left out.
- **Real improvement?:** Genuine. It makes the product legible to its intended users.
- **Risks:** Textbook limits assume independent readings. About a fifth of signals show clear likeness between neighbours, so those limits would alarm too often.

### M03 Alarm budget

**Complexity: Medium** · SECOM: Yes · Value: Core

- **What it does:** Works out how many false alarms a monitoring plan would raise, and tunes it to a number people can handle.
- **Why it is valuable:** With hundreds of signals, sensible rules alarm constantly. Teams then ignore them all.
- **What the user sees:** "For one false alarm a day, use these limits." A curve shows how much later a real change would then be noticed.
- **Today:** The product controls false finds per period, not alarms per day.
- **Approach:** Simulated run lengths by block resampling of a stable stretch, with limits shared across signal families.
- **Needs first:** [M02](#m02-control-chart-workbench) and [S05](#s05-signal-family-badge).
- **With SECOM:** Fully. With limits from the first quarter, a probe found 10 to 20 signals beyond three spreads on a typical part.
- **Real improvement?:** Genuine. It is the question that decides whether monitoring gets used.
- **Risks:** It needs a stretch accepted as stable, and SECOM may have none. Say what was assumed.

### M04 Any period against any other

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Compares any two time ranges the user selects.
- **Why it is valuable:** A fixed cut into eight can split one event in two, or hide it in a larger stretch.
- **What the user sees:** Drag on the timeline to choose A and B. The strip shows the difference, with failure rates for both.
- **Today:** Eight fixed periods, always against all earlier parts.
- **Approach:** The existing shift functions on demand, behind the rate limit, cached by range.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It turns a report into a tool.
- **Risks:** Free choice of ranges is a way to find anything. Count the comparisons made, and mark results as exploratory.

### M05 Reference manager

**Complexity: Medium** · SECOM: Yes · Value: Core

- **What it does:** Lets the user name a reference: all earlier parts, the previous period, a rolling window, or an approved stretch.
- **Why it is valuable:** A signal that moved once and stayed can count as shifted for a long time, because the past it is compared with holds the old level.
- **What the user sees:** A control reads "Compared with: everything before". Switching to "the previous period" shows only what is new.
- **Today:** One reference, everything before. S110, for example, shows as shifted in 4 of 4 periods.
- **Approach:** Give `replay` a reference argument, store results for each, and keep today's as the default.
- **Needs first:** None. Approved stretches also need storage for user records.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine. It separates "still different" from "changed again".
- **Risks:** The expected count differs for each reference, so the check against scattered stretches must be rerun before each is shown.

### M06 Signal family explorer

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Groups signals that move together, and reports shifts by family as well as by signal.
- **Why it is valuable:** "264 signals shifted" sounds like 264 events. Counting families shows how much is repetition.
- **What the user sees:** A map of families, each opening to its members. The Overview says "264 signals, in N families".
- **Today:** Grouping is used only to prepare the model's inputs.
- **Approach:** Rank correlation within periods, hierarchical clustering, and a stability score from resampling.
- **Needs first:** None. [S05](#s05-signal-family-badge) is the small version.
- **With SECOM:** Fully. At 0.95, 107 groups of two or more hold 275 signals.
- **Real improvement?:** Genuine. It reduces 590 things to a number a person can consider.
- **Risks:** Families are statistical. They must never be named after stations or machines.

### M07 Measurement coverage monitor

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Tracks which signals are measured on which parts, and when that changed.
- **Why it is valuable:** Missing readings move in blocks. That pattern shows the measuring plan changing, which the values cannot.
- **What the user sees:** A timeline of measuring plans: "From this part on, these signals are measured far more often".
- **Today:** Missing shares for each signal and period, with no view across signals.
- **Approach:** Group the distinct missing patterns, then date their changes with [M01](#m01-onset-finder)'s method.
- **Needs first:** [M01](#m01-onset-finder) helps.
- **With SECOM:** Fully. There are 36 distinct patterns, and a rough probe found 13 clear switches, the sharpest near parts 803 and 1,515.
- **Real improvement?:** Genuine and unusual. Few demonstrations treat missing values as information.
- **Risks:** Why a plan changed is unknown. Exploration found no link with failure within periods.

### M08 Compare two parts

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Sets the fingerprints of two parts, or of a part and a group, above each other.
- **Why it is valuable:** "What is different about this one?" is the oldest question in quality work.
- **What the user sees:** Two strips, then a third showing the difference, then the signals that differ most.
- **Today:** The design gallery shows two strips on made-up data. No screen does it with real parts.
- **Approach:** The existing strip and endpoint, plus a difference that ignores signals missing on either part.
- **Needs first:** [S02](#s02-find-and-browse-any-part), to choose parts.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine, and the design for it is already approved.
- **Risks:** With 590 signals, any two parts differ on several. Show how the difference compares with random pairs.

### M09 Nearest neighbours

**Complexity: Medium** · SECOM: Yes · Value: Useful

- **What it does:** Finds the parts most like a given one, from around the same time.
- **Why it is valuable:** Comparing a failed part with its closest passed neighbours is fairer than comparing it with the average.
- **What the user sees:** "Five most similar parts made within two days", with what still differs.
- **Today:** No similarity of any kind.
- **Approach:** A robust distance over one signal per family, restricted by time. 1,567 parts need no special index.
- **Needs first:** [M06](#m06-signal-family-explorer) for the families, [M08](#m08-compare-two-parts) to show the result.
- **With SECOM:** Fully for similarity. Whether similar parts share an outcome is unproven.
- **Real improvement?:** Genuine as a way to investigate, not as a predictor.
- **Risks:** With many signals, everything is about equally far apart. Report how much closer the neighbours are than random parts.

### M10 Notes and findings

**Complexity: Medium** · SECOM: Yes · Value: Core

- **What it does:** Lets people attach a note and a status to a signal, period or part.
- **Why it is valuable:** The product can show things but cannot remember what anyone concluded.
- **What the user sees:** "Looked at, no action" appears wherever that signal does. A list shows what is still open.
- **Today:** Saved simulator scenarios are the only thing a user can write.
- **Approach:** One table of plain text, with the same rule as scenarios: a reload never clears it.
- **Needs first:** Keys that survive a data reload.
- **With SECOM:** Fully. Any notes used in a demo would be examples, and labelled so.
- **Real improvement?:** Genuine. It is the first step from a report to a workbench.
- **Risks:** Without a login, names are only claims. Invented notes must never look like real plant history.

### M11 Evidence ledger

**Complexity: Medium** · SECOM: Yes · Value: Core

- **What it does:** Lists every claim the product makes, with its test, when the plan was fixed, the result, and whether it held.
- **Why it is valuable:** This project's best work is in how it checked itself, and the product barely shows it.
- **What the user sees:** Rows such as "Signals linked to failure: tested on later parts, did not hold". Each opens its record and commit.
- **Today:** The facts are spread over documents, JSON records and a few sentences on screen.
- **Approach:** Claims as structured records, generated from `docs/results` and checked by a test like `test_claims.py`.
- **Needs first:** None.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine, and perhaps the most distinctive thing the portfolio could show.
- **Risks:** A ledger that leaves out failures is worse than none. Make an entry part of adding any claim.

### M12 How much data would settle it?

**Complexity: Medium** · SECOM: Yes · Value: Core

- **What it does:** Calculates how many failures and parts are needed to confirm an effect of a given size.
- **Why it is valuable:** "Inconclusive" leaves people stuck. A number turns it into a plan.
- **What the user sees:** "To confirm an AUC of 0.60 you need about 72 failures, or 1,100 parts at this failure rate. The holdout had 24."
- **Today:** The planning calculation is a table in `TESTING.md`.
- **Approach:** The Hanley-McNeil approximation first, then simulation for drift and clustering. It can run in the browser.
- **Needs first:** None.
- **With SECOM:** Fully. It explains SECOM's limits and needs no new analysis of it.
- **Real improvement?:** Genuine. It is the bridge to a conversation about real data.
- **Risks:** The formula assumes independent parts and a steady rate. Both fail here, so treat the result as a minimum.

### M13 Score sandbox

**Complexity: Medium** · SECOM: Yes · Value: Useful

- **What it does:** Lets the user change a part's readings and see how the experimental score responds.
- **Why it is valuable:** It shows what the model reacts to, and how little that resembles a process rule.
- **What the user sees:** Start from a part, move a few signals, and watch the score and its reasons change. The holdout result stays on the page.
- **Today:** `POST /api/score` works and is tested, but no screen uses it.
- **Approach:** The existing endpoint and its rate limit, with a warning when a combination is unlike any real part.
- **Needs first:** None.
- **With SECOM:** Fully, for the model. It says nothing about the process.
- **Real improvement?:** Mixed. Good for explaining models, easy to misread as advice.
- **Risks:** The most dangerous small idea here: "lower S060 to reduce risk" is exactly the false conclusion. Title it "What the model reacts to".

### M14 How sure is this score?

**Complexity: Medium** · SECOM: Partly · Value: Strong

- **What it does:** Gives each risk score and rank a range.
- **Why it is valuable:** A rank of 12 means little if refitting would have made it 180.
- **What the user sees:** Each rank in the queue gets a bar for where refitted models would put it.
- **Today:** One score and one rank for each part. Uncertainty is shown for the model as a whole only.
- **Approach:** Refit on resampled development parts, score the holdout parts without using their results, and store the ranges.
- **Needs first:** Your approval: it adds a model analysis, though it changes no published result.
- **With SECOM:** Partly. Instability can be measured. Whether the ranges are right cannot be confirmed.
- **Real improvement?:** Genuine. It may show the weakness of the ranking better than any sentence.
- **Risks:** A range over refits is not the chance of failure. Holdout outcomes must not be used.

### M15 Failure rate monitor

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Tracks the failure rate part by part, and shows when it credibly changed.
- **Why it is valuable:** Failures are the outcome that matters, and they are summarised in eight blocks.
- **What the user sees:** A running rate with a band, and marked dates where a change is credible.
- **Today:** Rates per period, with intervals.
- **Approach:** A Bernoulli CUSUM or a Bayesian change-point model, with the delay before each alarm shown.
- **Needs first:** None. [M01](#m01-onset-finder) would share the display.
- **With SECOM:** Fully, as description. The drop in late August is already established.
- **Real improvement?:** Genuine.
- **Risks:** The history is known, so thresholds cannot be judged fairly on it. Never tie a change to a signal by date alone.

### M16 Drift map

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Shows all 590 signals against all periods in one picture.
- **Why it is valuable:** The strip shows one period at a time. The whole story has two dimensions.
- **What the user sees:** A heat map with signals across and time down. Families can be placed together. A cell opens that signal and period.
- **Today:** One strip per period, chosen from a list.
- **Approach:** Canvas drawing from `signal_period`, which already holds all 4,720 cells, in the existing colour ramp.
- **Needs first:** None. [S05](#s05-signal-family-badge) allows ordering by family.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine, and likely to become the product's best-known picture.
- **Risks:** Colour alone is not accessible. It needs a table, keyboard movement and spoken values, as the strip has.

### M17 Fool yourself

**Complexity: Medium** · SECOM: Yes · Value: Core

- **What it does:** Lets a visitor make classic mistakes on purpose, and watch false discoveries appear.
- **Why it is valuable:** People believe a lesson they have fallen for. This project has lived through several of these.
- **What the user sees:** "Shuffle the results. Now search 590 signals." Some look significant. Corrections are added one by one until they vanish.
- **Today:** Tests make these mistakes on purpose, where no user sees them.
- **Approach:** Synthetic data for the tricks, existing functions for the corrections, and precomputed runs for speed.
- **Needs first:** None.
- **With SECOM:** Fully, with synthetic or shuffled results that are labelled as such.
- **Real improvement?:** Genuine as teaching, and memorable in an interview.
- **Risks:** Screenshots of fake findings could escape. Put the Synthetic label inside the picture.

### M18 Inspection policy explorer

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Shows which assumption decides whether a policy pays, and where it beats random inspection.
- **Why it is valuable:** One answer from six guesses is fragile. The useful output is which guess matters.
- **What the user sees:** A ranked chart of sensitivities, and a map of costs showing where each policy wins.
- **Today:** One policy, and one chart against the share of failures found.
- **Approach:** Arithmetic in the browser, plus random draws from ranges the user enters.
- **Needs first:** [S18](#s18-inspections-that-miss-things).
- **With SECOM:** Fully. Costs are the user's, and results stay marked Simulated.
- **Real improvement?:** Genuine for decision support.
- **Risks:** Ranges entered by guesswork give precise-looking output. Never print a single "best" policy.

### M19 Alert rules and daily digest

**Complexity: Medium** · SECOM: Partly · Value: Useful

- **What it does:** Lets a user define what is worth telling them, and replays the digest for any past day.
- **Why it is valuable:** Monitoring that must be visited is forgotten.
- **What the user sees:** "Tell me when a family shifts in readings and stays shifted for 30 parts." The replay shows how often that would have fired.
- **Today:** No rules, no alerts, and no idea of "today".
- **Approach:** Rules as data, evaluated over the stored timeline. A digest inside the product first, with no email.
- **Needs first:** [M03](#m03-alarm-budget) and [M05](#m05-reference-manager).
- **With SECOM:** Partly. Rules can be replayed. Real alerts need live data.
- **Real improvement?:** Genuine once data arrives. With fixed data it demonstrates the idea.
- **Risks:** Tuning rules on the history that judges them flatters them. Show the count from scattered stretches too.

### M20 Likeness between neighbours

**Complexity: Medium** · SECOM: Yes · Value: Useful

- **What it does:** Shows how strongly each signal resembles its own recent past.
- **Why it is valuable:** It decides which tests are valid, and separates noise from slow wandering.
- **What the user sees:** On a signal: "Each part resembles the one before it a little (0.11)". The table can be sorted by it.
- **Today:** Handled inside the robustness check, with run lengths chosen by hand.
- **Approach:** Rank autocorrelation with resampled ranges, and an effective sample size.
- **Needs first:** None.
- **With SECOM:** Fully. A probe gave a median of 0.11, and more than 0.2 for 21% of signals.
- **Real improvement?:** Genuine for specialists, and it strengthens [M02](#m02-control-chart-workbench) and [M03](#m03-alarm-budget).
- **Risks:** Drift itself creates likeness. Report it with the trend removed as well.

### M21 Workspaces and command palette

**Complexity: Medium** · SECOM: Yes · Value: Useful

- **What it does:** Extends Ctrl+K to parts, periods, screens and actions, and saves named sets of views.
- **Why it is valuable:** An investigation needs several views at once and is picked up again later.
- **What the user sees:** Ctrl+K, "period 7". A saved workspace reopens the same signals and filters.
- **Today:** Ctrl+K opens signals only. Addresses can be shared but not named or grouped.
- **Approach:** Filters already live in the address, so a workspace is a named list of addresses.
- **Needs first:** None. [M10](#m10-notes-and-findings) would share its storage.
- **With SECOM:** Fully.
- **Real improvement?:** Genuine productivity for frequent users.
- **Risks:** Old addresses must keep working after screens change.

### M22 Reproduce it here

**Complexity: Medium** · SECOM: Yes · Value: Strong

- **What it does:** Reruns a published result inside the product and compares it with the record.
- **Why it is valuable:** "Reproducible" is easy to claim. Watching it match is different.
- **What the user sees:** Choose "Robustness check" and press Run. Progress appears, then "Identical to the published record".
- **Today:** The `--reproduce` command needs a development setup.
- **Approach:** One background worker with its own limits, fast records first. No job may score the holdout.
- **Needs first:** A worker process beside the app.
- **With SECOM:** Fully. LightGBM took 48 minutes, so it may need to stay out.
- **Real improvement?:** Genuine for credibility, and rare in portfolios.
- **Risks:** Long jobs can slow a laptop. Results may differ in the last digits on other processors, so state the tolerance.

## Large features

| ID | Feature | SECOM | Value |
|---|---|---|---|
| [L01](#l01-change-events) | Change events | Yes | Core |
| [L02](#l02-time-machine) | Time machine | Yes | Core |
| [L03](#l03-multivariate-monitor-that-does-not-cry-wolf) | Multivariate monitor that does not cry wolf | Yes | Core |
| [L04](#l04-operating-states) | Operating states | Yes | Strong |
| [L05](#l05-bring-your-own-data) | Bring your own data | Yes | Core |
| [L06](#l06-planted-fault-laboratory) | Planted fault laboratory | Yes | Core |
| [L07](#l07-investigation-workbench) | Investigation workbench | Partly | Core |
| [L08](#l08-detector-league) | Detector league | Yes | Strong |
| [L09](#l09-adaptation-study) | Adaptation study | Partly | Strong |
| [L10](#l10-a-model-that-can-decline) | A model that can decline | Partly | Strong |
| [L11](#l11-experiment-planner) | Experiment planner | Partly | Strong |
| [L12](#l12-measurement-system-study) | Measurement system study | No | Strong |
| [L13](#l13-capability-and-tolerance-view) | Capability and tolerance view | No | Strong |
| [L14](#l14-part-history-and-traceability) | Part history and traceability | No | Strong |
| [L15](#l15-live-connection) | Live connection | Partly | Strong |
| [L16](#l16-report-studio) | Report studio | Yes | Strong |
| [L17](#l17-people-roles-and-audit-trail) | People, roles and audit trail | No data needed | Useful |
| [L18](#l18-measure-less-know-the-same) | Measure less, know the same | Partly | Strong |

### L01 Change events

**Complexity: Large** · SECOM: Yes · Value: Core

- **What it does:** Turns hundreds of separate signal shifts into a short list of dated process events.
- **Why it is valuable:** Nobody can investigate 264 shifts. A handful of events, each with its signals, is a day's work.
- **What the user sees:** The Overview opens with a timeline: "Around 3 Sept: 35 signals in 12 families changed level, with no change in measuring". An event opens its own page.
- **Today:** Counts per period, and a top ten. Nothing links signals that changed together.
- **Approach:** Onsets from [M01](#m01-onset-finder), clustered in time with a limit set by resampled stretches. Each event stores its signals, families, type (readings or measuring) and certainty.
- **Needs first:** [M01](#m01-onset-finder), [S14](#s14-split-a-shift-into-readings-and-measuring) and [M06](#m06-signal-family-explorer).
- **With SECOM:** Yes. In a rough probe, change dates bunched: one stretch of 40 parts near 3 September held 35 signals.
- **Real improvement?:** Genuine. This is the largest single improvement available to the Monitoring side.
- **Risks:** Signals changing together may share a cause or a calendar. Never say which, and test the clustering on stretches where nothing was planted.

### L02 Time machine

**Complexity: Large** · SECOM: Yes · Value: Core

- **What it does:** Replays the three months as if live. Every screen shows only what was known at the chosen moment.
- **Why it is valuable:** Hindsight makes any monitoring look clever. This shows what the product would really have said, and when.
- **What the user sees:** A play button and a date. Parts arrive, limits update, events open, and results appear only after a delay the user sets. "You are in 4 September".
- **Today:** Scores and shifts look backwards only, but screens show the whole record at once.
- **Approach:** An "as of" parameter on every query, tables stored by period, and one test that no answer changes when later data is altered.
- **Needs first:** [S01](#s01-a-usual-range-without-hindsight) and [M05](#m05-reference-manager). [L01](#l01-change-events) makes it far more interesting.
- **With SECOM:** Yes. SECOM has real timestamps, which suits it well.
- **Real improvement?:** Genuine, and the best demonstration the project could give.
- **Risks:** The delay before results are known is not in the data, so it is the user's assumption. A single missed look-ahead would spoil the claim.

### L03 Multivariate monitor that does not cry wolf

**Complexity: Large** · SECOM: Yes · Value: Core

- **What it does:** Watches all signals together and reports when their combination is unusual, with a false alarm rate that has been checked.
- **Why it is valuable:** A part can be normal on every signal and still be an unusual combination.
- **What the user sees:** One chart for the whole process, with a limit. Selecting an alarm shows the signal families that contributed.
- **Today:** Every signal is judged alone.
- **Approach:** One signal per family, shrinkage covariance or robust PCA, T-squared and residual charts, and limits set on parts the model did not see.
- **Needs first:** [M06](#m06-signal-family-explorer), [M05](#m05-reference-manager) and [M03](#m03-alarm-budget).
- **With SECOM:** Yes, with care. The textbook version fails here: in a probe, the residual chart flagged every unseen part, even from the stretch it was fitted on.
- **Real improvement?:** Genuine. Solving that failure openly is worth more than the chart.
- **Risks:** 390 reference parts against 440 signals is little. If no design holds its false alarm rate, the honest result is to publish that.

### L04 Operating states

**Complexity: Large** · SECOM: Yes · Value: Strong

- **What it does:** Groups stretches of production that look alike, and shows when the process moved between them.
- **Why it is valuable:** A process may return to an earlier state. "Everything before" hides that.
- **What the user sees:** A band across the timeline in a few patterns: state A, then B, then A again. Any state can be chosen as a reference.
- **Today:** No idea of state. Each period is compared with the whole past.
- **Approach:** Clustering or a hidden Markov model on family summaries, with the number of states chosen by stability under resampling.
- **Needs first:** [M06](#m06-signal-family-explorer) and [L01](#l01-change-events).
- **With SECOM:** Yes, as description. Whether the states mean anything cannot be checked.
- **Real improvement?:** Genuine, if the states prove stable.
- **Risks:** Clustering always returns clusters. If resampling does not reproduce them, do not show them.

### L05 Bring your own data

**Complexity: Large** · SECOM: Yes · Value: Core

- **What it does:** Lets the user load a table of parts, map its columns, and get the Monitoring screens for it.
- **Why it is valuable:** Today the product is a study of one dataset. This makes it a tool.
- **What the user sees:** Upload a CSV, say which column is the time and which the result, see the validation report, then open the Overview.
- **Today:** 590 signals, eight periods and SECOM's file format are written into the code, the database and the interface.
- **Approach:** A dataset table and a dataset key on every result, a schema built from a mapping, background jobs, and upload limits. Monitoring first, with no model.
- **Needs first:** Your approval: this is a change of architecture. [S10](#s10-data-quality-panel) helps.
- **With SECOM:** Yes. SECOM becomes the built-in example, and its published results act as the regression test.
- **Real improvement?:** Genuine. It decides whether this is a platform or a case study.
- **Risks:** A user's file is untrusted input. Their data must never leave the computer. Experimental screens must not appear for data nobody has evaluated.

### L06 Planted fault laboratory

**Complexity: Large** · SECOM: Yes · Value: Core

- **What it does:** Plants known changes in real process data and measures which detectors find them, and how fast.
- **Why it is valuable:** No one can say how good the monitoring is, because the true changes in SECOM are unknown.
- **What the user sees:** Choose a fault: a step, a slope, a dead sensor, a broken relationship. See the chance of finding it, the delay, and the false alarms.
- **Today:** Planted signals exist in automated tests, on random numbers.
- **Approach:** Resampled stretches of real parts plus injected changes, a grid of sizes, and stored power curves.
- **Needs first:** A common interface for detectors. [M03](#m03-alarm-budget) shares the machinery.
- **With SECOM:** Yes, and it suits it well. Labels are not needed. The result is marked semi-synthetic.
- **Real improvement?:** Genuine. It gives the product measured performance that does not rest on 24 failures.
- **Risks:** Detectors are only tested on the faults someone imagined. The background already contains unknown changes.

### L07 Investigation workbench

**Complexity: Large** · SECOM: Partly · Value: Core

- **What it does:** Gives each question its own case: evidence, competing explanations, checks, decision and outcome.
- **Why it is valuable:** Finding a change is the start. The work is in ruling explanations out.
- **What the user sees:** Open a case from an event. Pin charts. List explanations, and what would count against each. Close it with a decision that prints as a structured problem report.
- **Today:** There are no cases and no memory. Evidence cannot be collected.
- **Approach:** Tables for case, evidence, hypothesis and action. Evidence stores the query and data version, so it can be redrawn.
- **Needs first:** [M10](#m10-notes-and-findings) and [L01](#l01-change-events).
- **With SECOM:** Partly. The workflow runs on SECOM, but real explanations need plant knowledge that the data lacks.
- **Real improvement?:** Genuine. It is where a quality team would spend its day.
- **Risks:** Example cases must be labelled as examples. The word "root cause" may appear only as a person's entry, never as the product's conclusion.

### L08 Detector league

**Complexity: Large** · SECOM: Yes · Value: Strong

- **What it does:** Compares monitoring methods on the same terms: equal false alarms, then who finds changes sooner.
- **Why it is valuable:** Claims that one method is better are usually made at different false alarm rates.
- **What the user sees:** A table of methods with delay, missed changes and intervals, and a button to see where each one fails.
- **Today:** One method, the population stability index.
- **Approach:** Detectors behind one interface: stability index, Kolmogorov-Smirnov, energy distance, EWMA, classifier two-sample tests. Rules are fixed before running.
- **Needs first:** [L06](#l06-planted-fault-laboratory).
- **With SECOM:** Yes. Labels are not used.
- **Real improvement?:** Genuine. It either justifies today's method or replaces it on evidence.
- **Risks:** Replacing the published method would change headline numbers, so it needs your decision. The league itself does not.

### L09 Adaptation study

**Complexity: Large** · SECOM: Partly · Value: Strong

- **What it does:** Asks whether a model that is refitted regularly, or weights recent parts more, would have coped better with the changing process.
- **Why it is valuable:** The case study names retraining as the obvious next question.
- **What the user sees:** A chart of policies: never refit, refit weekly, recent parts only. Each has a wide interval, and a line showing what could be concluded.
- **Today:** One model, fitted once for each window.
- **Approach:** Forward-only evaluation on development parts, with the analysis plan committed first.
- **Needs first:** Your approval, because it touches the evaluation strategy.
- **With SECOM:** Partly. Development has 22 failures in its later windows, so only a very large gain would show. The holdout cannot be used again.
- **Real improvement?:** Genuine as a study, but likely to end "cannot tell".
- **Risks:** The temptation to use the holdout once more. The code already refuses, and that must stay.

### L10 A model that can decline

**Complexity: Large** · SECOM: Partly · Value: Strong

- **What it does:** Lets the scoring step say "I have no basis to score this part".
- **Why it is valuable:** A system that always answers is trusted too much or not at all.
- **What the user sees:** Some parts in the queue read "Not scored: unlike anything the model learned from", with the reason.
- **Today:** Every later part gets a score, however far the process has moved.
- **Approach:** A distance to the training parts, with a limit set on development parts only. Conformal methods that adapt to drift as a second step.
- **Needs first:** [L03](#l03-multivariate-monitor-that-does-not-cry-wolf) and your approval.
- **With SECOM:** Partly. Being unlike the training data can be measured. Whether declining improves decisions cannot be shown with so few failures.
- **Real improvement?:** Genuine, and a good fit for what this product stands for.
- **Risks:** Conformal guarantees assume that past and future are exchangeable, which is false here. Do not print a guarantee.

### L11 Experiment planner

**Complexity: Large** · SECOM: Partly · Value: Strong

- **What it does:** Helps design a controlled trial: which settings to vary, in what order, with how many parts.
- **Why it is valuable:** Monitoring can suggest what to look at. Only an experiment can show what matters.
- **What the user sees:** List factors and limits, choose an effect worth finding, and receive a run sheet with randomised order, blocks and the chance of success.
- **Today:** Nothing about experiments.
- **Approach:** Factorial, fractional factorial, response surface and optimal designs, checked against published tables, with power by simulation.
- **Needs first:** [M12](#m12-how-much-data-would-settle-it).
- **With SECOM:** Partly. Planning works without data. SECOM has no factors that could be set, so a demonstration must be synthetic.
- **Real improvement?:** Genuine. It is the honest next step after "this is not a cause".
- **Risks:** A neat run sheet can hide unsafe settings. It must ask the user to confirm limits, and never suggest settings of its own.

### L12 Measurement system study

**Complexity: Large** · SECOM: No · Value: Strong

- **What it does:** Works out how much of a signal's spread comes from the measuring itself.
- **Why it is valuable:** Part of every shift may be the gauge, not the process.
- **What the user sees:** Enter a repeat-measurement study and see the share due to equipment, operators and parts. Signals with weak gauges carry a mark elsewhere.
- **Today:** Nothing. The product cannot separate the two, and does not claim to.
- **Approach:** Crossed and nested variance components with intervals, checked against published examples.
- **Needs first:** [L05](#l05-bring-your-own-data).
- **With SECOM:** No. It needs repeated measurements of the same parts. Only synthetic studies could be shown.
- **Real improvement?:** Genuine for a plant.
- **Risks:** Without real studies it would be a calculator with sample data.

### L13 Capability and tolerance view

**Complexity: Large** · SECOM: No · Value: Strong

- **What it does:** Compares what the process does with what the drawing allows.
- **Why it is valuable:** A shift inside tolerance and a shift towards a limit deserve different reactions.
- **What the user sees:** Each signal with limits shows its margin, capability with an interval, and whether the process is steady enough for the figure to mean anything.
- **Today:** No tolerances anywhere. "Usual" means usual, not acceptable.
- **Approach:** Capability for normal and skewed signals, refused when the stability check fails.
- **Needs first:** [L05](#l05-bring-your-own-data), and limits supplied by the user.
- **With SECOM:** No. SECOM has no limits, and inventing them is not allowed.
- **Real improvement?:** Genuine, and expected by manufacturing readers.
- **Risks:** Capability of an unstable process is meaningless, and SECOM's process is unstable.

### L14 Part history and traceability

**Complexity: Large** · SECOM: No · Value: Strong

- **What it does:** Connects each part to its batch, machine, tool, operator shift and material.
- **Why it is valuable:** Most real investigations end with "they all went through the same machine".
- **What the user sees:** Select failed parts and see what they have in common more often than passed ones do, with a correction for how many things were checked.
- **Today:** None. The specification rules out line and station analytics because the data has none.
- **Approach:** A graph of part, lot, step and equipment in PostgreSQL, and stratified comparisons by time.
- **Needs first:** [L05](#l05-bring-your-own-data) and real traceability data.
- **With SECOM:** No. SECOM holds no identities, and none may be implied.
- **Real improvement?:** Genuine, and perhaps the most useful feature of all in a plant.
- **Risks:** Machines and dates go together, so a shared machine may only be a shared week.

### L15 Live connection

**Complexity: Large** · SECOM: Partly · Value: Strong

- **What it does:** Takes in measurements as they are made, from files, message queues or machine interfaces.
- **Why it is valuable:** Monitoring matters only if it is on time.
- **What the user sees:** A status line: "Last part 4 minutes ago". New parts appear, late or repeated ones are handled, and a lost source is reported.
- **Today:** One historical load that replaces everything.
- **Approach:** Append-only intake with validation, then adapters for watched folders, MQTT and OPC UA. A simulator plays SECOM at any speed.
- **Needs first:** [L02](#l02-time-machine) and [L05](#l05-bring-your-own-data). Your approval, since live machine integration is out of scope today.
- **With SECOM:** Partly. Replaying SECOM proves the plumbing, not the value.
- **Real improvement?:** Genuine for a plant. For a portfolio, [L02](#l02-time-machine) gives most of the effect at less cost.
- **Risks:** Connections to machines raise safety and security questions. Read only, always.

### L16 Report studio

**Complexity: Large** · SECOM: Yes · Value: Strong

- **What it does:** Builds repeatable reports whose every number stays linked to its source.
- **Why it is valuable:** Weekly quality reports are assembled by hand, and numbers go stale.
- **What the user sees:** Arrange sections, choose a period, and publish a fixed edition. Next week's edition is one button, with what changed since the last.
- **Today:** No reports. Figures in the project's own documents are checked by a test.
- **Approach:** Templates over the same API, stored editions with data version, and print styles. [S06](#s06-cite-this-figure) and [S13](#s13-one-page-period-report) are the first parts.
- **Needs first:** [S06](#s06-cite-this-figure), [S13](#s13-one-page-period-report) and [M10](#m10-notes-and-findings).
- **With SECOM:** Yes.
- **Real improvement?:** Genuine. It extends the project's tested-claims idea to its users.
- **Risks:** Generated prose must come from fixed sentences tied to values, as `words.ts` does now.

### L17 People, roles and audit trail

**Complexity: Large** · SECOM: No data needed · Value: Useful

- **What it does:** Adds sign-in, roles and a record of who changed what.
- **Why it is valuable:** Notes, approvals and shared use need to know who is who.
- **What the user sees:** Viewer, engineer and approver see different actions. Every change has a history.
- **Today:** No login by design. The product answers only on one computer.
- **Approach:** An established identity provider through OpenID Connect, roles checked in the API, and an append-only log.
- **Needs first:** Your approval: it reopens D-014.
- **With SECOM:** Does not depend on the data.
- **Real improvement?:** Needed for a team, of little value for one user.
- **Risks:** A half-built login is worse than none. Do it when a second person needs the product, not before.

### L18 Measure less, know the same

**Complexity: Large** · SECOM: Partly · Value: Strong

- **What it does:** Shows which signals add little because others already carry their information.
- **Why it is valuable:** Measuring costs time. With 590 signals, many repeat each other.
- **What the user sees:** Set how much information to keep, and see a smaller set of signals and what would be lost: which planted changes would be missed.
- **Today:** Redundant signals are dropped inside the model, with no view of the trade.
- **Approach:** Subset choice within families, scored by how well the rest can be rebuilt on later parts and by detection power from [L06](#l06-planted-fault-laboratory).
- **Needs first:** [M06](#m06-signal-family-explorer) and [L06](#l06-planted-fault-laboratory).
- **With SECOM:** Partly. 116 signals never vary and 275 sit in tight groups. SECOM does not hold measuring costs.
- **Real improvement?:** Genuine, and a different kind of value from finding failures.
- **Risks:** A signal that repeats today may be the only warning tomorrow. Never call one useless.

## Level-breaking features

| ID | Feature | SECOM | Value |
|---|---|---|---|
| [X01](#x01-the-sceptic) | The sceptic | Yes | Core |
| [X02](#x02-virtual-factory) | Virtual factory | Partly | Core |
| [X03](#x03-quality-gym) | Quality gym | Partly | Core |
| [X04](#x04-sealed-prediction-registry) | Sealed prediction registry | Partly | Core |
| [X05](#x05-guided-experiment-loop) | Guided experiment loop | No | Strong |
| [X06](#x06-investigation-assistant-with-receipts) | Investigation assistant with receipts | Yes | Strong |
| [X07](#x07-process-landscape) | Process landscape | Yes | Strong |
| [X08](#x08-process-memory) | Process memory | Partly | Strong |
| [X09](#x09-causal-readiness-studio) | Causal readiness studio | Partly | Strong |
| [X10](#x10-plug-in-workshop) | Plug-in workshop | Yes | Strong |
| [X11](#x11-fleet-view) | Fleet view | No | Strong |
| [X12](#x12-validation-dossier) | Validation dossier | Yes | Strong |
| [X13](#x13-shared-learning-without-shared-data) | Shared learning without shared data | No | Useful |

### X01 The sceptic

**Complexity: Very Large** · SECOM: Yes · Value: Core

- **What it does:** Cross-examines any claim before anyone acts on it, and reports which tests it survived.
- **Why it is valuable:** Most false findings in factories fail a few standard questions that nobody asked.
- **What the user sees:** Select "S060 is higher in failed parts" and press Challenge. It answers in turn: is it the calendar? Is it one of 590 tries? Does it last in later parts? Is it a repeat of another signal? The verdict is "Did not last".
- **Today:** The project asked these questions by hand, once, for two claims. The answers are fixed text on screen.
- **Approach:** A language for claims (signal, group, period, effect), a set of tests for each kind, resampling in a worker, and results filed in the evidence ledger.
- **Needs first:** [M11](#m11-evidence-ledger), [M06](#m06-signal-family-explorer) and a worker process. [L06](#l06-planted-fault-laboratory) to measure how often it is wrong.
- **With SECOM:** Yes. SECOM supplies real claims that fail, which is ideal.
- **Real improvement?:** Genuine, and the idea most its own. It turns this project's method into a product.
- **Risks:** Running it on many claims is itself a search, so it must keep count. Passing every test is still not proof of cause.

### X02 Virtual factory

**Complexity: Very Large** · SECOM: Partly · Value: Core

- **What it does:** Simulates a process whose true causes are known, with signals, drift, maintenance, gaps and failures.
- **Why it is valuable:** Every hard question here ends with "the data cannot say". A simulated process can.
- **What the user sees:** Choose a process, start it, break something, and watch every screen react. Then reveal what was really wrong.
- **Today:** A test fixture makes independent random numbers with a few planted properties.
- **Approach:** A structural model: hidden states drive families of signals, with realistic gaps and rare failures, and a scenario file for each run.
- **Needs first:** [L05](#l05-bring-your-own-data), so that it loads as another dataset.
- **With SECOM:** Partly. SECOM can lend its shape, such as its correlations and gaps. It cannot supply causes, so this is not a twin of that line.
- **Real improvement?:** Genuine. It is the foundation for [X03](#x03-quality-gym), [X05](#x05-guided-experiment-loop) and fair testing.
- **Risks:** "Digital twin" would be an overclaim without a real process behind it. Call it a simulated process, and mark every screen Synthetic.

### X03 Quality gym

**Complexity: Very Large** · SECOM: Partly · Value: Core

- **What it does:** Trains people in investigation, using simulated problems with known answers.
- **Why it is valuable:** Judgement is learned slowly in plants, because the truth is rarely revealed.
- **What the user sees:** "Failures doubled on Tuesday. You have 20 tests to spend." The player investigates with the real screens, then sees the truth, their wasted steps and their false conclusions.
- **Today:** A read-only demo.
- **Approach:** Scenarios from [X02](#x02-virtual-factory), a budget, a record of steps, and scoring against the truth.
- **Needs first:** [X02](#x02-virtual-factory), [L07](#l07-investigation-workbench) and [L02](#l02-time-machine).
- **With SECOM:** Partly. A round on SECOM can be played without a reveal. The rest is simulated.
- **Real improvement?:** Genuine, and original. It would be hard to forget in an interview.
- **Risks:** Game scoring can reward guessing. Score calibration and reasoning, not only the answer.

### X04 Sealed prediction registry

**Complexity: Very Large** · SECOM: Partly · Value: Core

- **What it does:** Records every forecast before the outcome exists, then scores it as results arrive, without a one-shot test.
- **Why it is valuable:** The holdout can be used once. A plant needs evidence that grows every week and may be checked at any time.
- **What the user sees:** A register of sealed forecasts. As results arrive, a line climbs or falls: "Evidence so far: not enough to act".
- **Today:** A single final test, refused a second time by the code.
- **Approach:** Append-only records with hashes, and sequential tests (e-values or confidence sequences) that stay valid however often one looks.
- **Needs first:** New data, and your approval of the method.
- **With SECOM:** Partly. The machinery can be shown on simulated streams. SECOM has no unseen future left.
- **Real improvement?:** Genuine. It answers the project's own central limitation.
- **Risks:** On SECOM it would be theatre, so do not run it there. Hashes prove order only if someone else also holds them.

### X05 Guided experiment loop

**Complexity: Very Large** · SECOM: No · Value: Strong

- **What it does:** Proposes the next most informative experiment, learns from its result, and stops when the question is settled.
- **Why it is valuable:** Trials are slow and costly. Choosing the next one well can save most of them.
- **What the user sees:** The screen shows what is believed, what is unsure, and three candidate trials with what each could teach. A person approves every one.
- **Today:** Nothing proposes or learns.
- **Approach:** Bayesian optimisation with limits, or Bayesian design of experiments, against [X02](#x02-virtual-factory) first.
- **Needs first:** [L11](#l11-experiment-planner) and [X02](#x02-virtual-factory).
- **With SECOM:** No. It needs a process that can be changed. The loop can be shown on the virtual factory.
- **Real improvement?:** Genuine, with the greatest distance between demonstration and use.
- **Risks:** Never connect it to real settings. It must propose, with a person deciding, inside hard limits.

### X06 Investigation assistant with receipts

**Complexity: Very Large** · SECOM: Yes · Value: Strong

- **What it does:** Answers questions in plain language by running the product's own analyses, and links every number to its source.
- **Why it is valuable:** Many people who need these answers will never learn the screens.
- **What the user sees:** "What changed before the rise in late September?" It replies with the events, their expected counts, links to each view, and what the data cannot say.
- **Today:** Fixed sentences and a search by signal name.
- **Approach:** A language model that may only call the existing read-only API. Numbers are filled in by code, and answers without a source are refused. A test set includes questions that should be declined.
- **Needs first:** [L01](#l01-change-events) and [X01](#x01-the-sceptic). Your approval: a hosted model costs money and sends data out, and a local one needs a capable computer.
- **With SECOM:** Yes. The data is public, which lowers the risk of a hosted model.
- **Real improvement?:** Genuine only if it refuses well. Without that, it undoes the project's best quality.
- **Risks:** Fluent causal stories are exactly what these models produce. Judge it first on how often it wrongly explains a failure.

### X07 Process landscape

**Complexity: Very Large** · SECOM: Yes · Value: Strong

- **What it does:** Draws the whole record, 590 signals by 1,567 parts, as one surface that can be explored from the season down to a single reading.
- **Why it is valuable:** It lets people see structure that no summary was built to show.
- **What the user sees:** Zoom from three months to one part without changing screen. Re-order signals by family. Events appear as fronts running across the surface.
- **Today:** A strip for one period, and charts for one signal.
- **Approach:** WebGL or WebGPU tiles over about 925,000 cells, orderings worked out in advance, and a text and table route to the same facts.
- **Needs first:** [M06](#m06-signal-family-explorer), [M16](#m16-drift-map) and [L01](#l01-change-events).
- **With SECOM:** Yes.
- **Real improvement?:** Mixed. Striking, and useful for exploring, but [M16](#m16-drift-map) gives much of the value for far less work.
- **Risks:** People see patterns in noise. Offer "show me the same picture, shuffled" beside it.

### X08 Process memory

**Complexity: Very Large** · SECOM: Partly · Value: Strong

- **What it does:** Remembers every event, case and outcome, and recalls similar ones when something new happens.
- **Why it is valuable:** Plants solve the same problem again every few years, because the last answer left with someone.
- **What the user sees:** A new event shows "Resembles the event of 3 Sept in 9 of 12 families. That case closed with no action".
- **Today:** Each load replaces all results. Only scenarios survive.
- **Approach:** Versioned results, an event signature by signal family, similarity search, and links between event, case, action and outcome.
- **Needs first:** [L01](#l01-change-events), [L07](#l07-investigation-workbench) and [L05](#l05-bring-your-own-data).
- **With SECOM:** Partly. Event similarity can be shown. Useful memory needs years of real cases.
- **Real improvement?:** Genuine, and it grows in value with use.
- **Risks:** A past answer can anchor people to the wrong cause. Show what differs as clearly as what matches.

### X09 Causal readiness studio

**Complexity: Very Large** · SECOM: Partly · Value: Strong

- **What it does:** Takes a suspected cause and says what data or trial would be needed to support it.
- **Why it is valuable:** People ask "why" whatever the product says. This gives the question a proper path.
- **What the user sees:** Draw what might affect what. The product lists rival explanations, what should be recorded, and whether current data could ever answer.
- **Today:** The product says that no cause is known, and stops there.
- **Approach:** Causal diagrams, checks of whether an effect can be identified, tests of what the diagram implies, and sensitivity to hidden causes.
- **Needs first:** [L07](#l07-investigation-workbench) and [L11](#l11-experiment-planner). [X02](#x02-virtual-factory) for teaching.
- **With SECOM:** Partly. On SECOM the answer is nearly always "cannot be answered", with reasons. That is worth showing.
- **Real improvement?:** Genuine for experts. It needs careful design to help anyone else.
- **Risks:** A drawn arrow looks like a fact. Diagrams must be marked as a person's assumptions.

### X10 Plug-in workshop

**Complexity: Very Large** · SECOM: Yes · Value: Strong

- **What it does:** Lets others add detectors, importers, charts and report sections without changing the core.
- **Why it is valuable:** Every plant has its own rules. No single team can build them all.
- **What the user sees:** A page of installed plug-ins, each with a measured false alarm rate and the planted faults it finds.
- **Today:** Module boundaries are enforced, but there is nothing to extend.
- **Approach:** Python entry points with typed contracts, separate processes with limits, and [L06](#l06-planted-fault-laboratory) as the entry examination.
- **Needs first:** [L05](#l05-bring-your-own-data), [L06](#l06-planted-fault-laboratory) and [L08](#l08-detector-league).
- **With SECOM:** Yes.
- **Real improvement?:** Genuine if there are outside users. Before that, the contracts help and the marketplace does not.
- **Risks:** A plug-in runs someone else's code. Start with ones shipped in the repository.

### X11 Fleet view

**Complexity: Very Large** · SECOM: No · Value: Strong

- **What it does:** Monitors many lines, products and plants together, and tells local problems from shared ones.
- **Why it is valuable:** "Is it only us?" is the first question in any company with more than one line.
- **What the user sees:** A map of lines by how unusual each is now. An event seen on three lines is shown once, as shared.
- **Today:** One line, one dataset.
- **Approach:** Hierarchical models that let lines borrow strength, alarm limits across the fleet, and storage by site.
- **Needs first:** [L05](#l05-bring-your-own-data), [L15](#l15-live-connection) and [L17](#l17-people-roles-and-audit-trail).
- **With SECOM:** No. It needs several comparable lines. Simulated ones could show the screens.
- **Real improvement?:** Genuine at company scale.
- **Risks:** Comparing plants has consequences for people. Differences in measuring can look like differences in quality.

### X12 Validation dossier

**Complexity: Very Large** · SECOM: Yes · Value: Strong

- **What it does:** Writes a complete, checkable file on any model or monitor: purpose, data, tests, limits, changes and sign-offs.
- **Why it is valuable:** Regulated industries will not use a model without one, and writing it takes weeks.
- **What the user sees:** Choose a monitor and export its dossier. Gaps are listed first: "No check on later production".
- **Today:** A hand-written model card, with a test for some of its figures.
- **Approach:** A structured record behind every section, completeness rules, and fixed editions from [L16](#l16-report-studio).
- **Needs first:** [M11](#m11-evidence-ledger), [L16](#l16-report-studio) and [X01](#x01-the-sceptic).
- **With SECOM:** Yes. The existing model is a good first subject, because its file would say "do not use".
- **Real improvement?:** Genuine, and it shows a side of machine learning that few portfolios do.
- **Risks:** It must not claim to meet any named standard without someone qualified checking.

### X13 Shared learning without shared data

**Complexity: Very Large** · SECOM: No · Value: Useful

- **What it does:** Lets several companies compare process behaviour without revealing their measurements.
- **Why it is valuable:** Failures are rare in every plant. Together there might be enough to learn from.
- **What the user sees:** "Your false alarm rate is typical of 12 similar lines", with no one's data exposed.
- **Today:** A single local installation.
- **Approach:** Summaries with differential privacy first, then federated estimation.
- **Needs first:** [L05](#l05-bring-your-own-data), [X11](#x11-fleet-view), several partners and legal agreements.
- **With SECOM:** No. Splitting SECOM into pretend companies would show the mechanics only.
- **Real improvement?:** Genuine in principle, but the furthest from this project.
- **Risks:** Small groups leak information. Trust and contracts are harder than the code.

## The ten most transformative

| | Feature | Why it is here |
|---|---|---|
| 1 | [X01](#x01-the-sceptic) The sceptic | Turns the project's way of working into something others can use |
| 2 | [L01](#l01-change-events) Change events | Replaces hundreds of shifts with a few things to look at |
| 3 | [L02](#l02-time-machine) Time machine | Proves what monitoring would have said at the time |
| 4 | [L05](#l05-bring-your-own-data) Bring your own data | Changes a study of one dataset into a product |
| 5 | [X02](#x02-virtual-factory) Virtual factory | Gives the known truth that real data never will |
| 6 | [L07](#l07-investigation-workbench) Investigation workbench | Moves from showing to deciding |
| 7 | [L06](#l06-planted-fault-laboratory) Planted fault laboratory | Measures how good the monitoring is |
| 8 | [X04](#x04-sealed-prediction-registry) Sealed prediction registry | Removes the limit of a single final test |
| 9 | [X03](#x03-quality-gym) Quality gym | A new use for the product: teaching judgement |
| 10 | [L03](#l03-multivariate-monitor-that-does-not-cry-wolf) Multivariate monitor that does not cry wolf | Sees what one-signal-at-a-time monitoring cannot |

## The ten best for recruiters and a portfolio

| | Feature | Why it is here |
|---|---|---|
| 1 | [L02](#l02-time-machine) Time machine | Explains itself in thirty seconds of video |
| 2 | [X01](#x01-the-sceptic) The sceptic | Shows statistical judgement as working software |
| 3 | [M17](#m17-fool-yourself) Fool yourself | Interviewers can try it, and will remember it |
| 4 | [L01](#l01-change-events) Change events | A clear before and after: from 264 shifts to a few events |
| 5 | [M11](#m11-evidence-ledger) Evidence ledger | Shows a failed claim, its test and its correction in public |
| 6 | [L06](#l06-planted-fault-laboratory) Planted fault laboratory | Measured performance with no dependence on 24 failures |
| 7 | [M16](#m16-drift-map) Drift map | The picture for the top of the README |
| 8 | [L03](#l03-multivariate-monitor-that-does-not-cry-wolf) Multivariate monitor that does not cry wolf | Opens with the textbook method failing, then fixes it |
| 9 | [X03](#x03-quality-gym) Quality gym | Original, and hard to forget |
| 10 | [L05](#l05-bring-your-own-data) Bring your own data | Proves the engineering generalises |

## The ten most valuable with today's data

| | Feature | Why it is here |
|---|---|---|
| 1 | [L01](#l01-change-events) Change events | The largest gain for the Monitoring side |
| 2 | [S14](#s14-split-a-shift-into-readings-and-measuring) Split a shift into readings and measuring | Small work, large gain in meaning |
| 3 | [M01](#m01-onset-finder) Onset finder | Dates instead of periods, and the base for [L01](#l01-change-events) |
| 4 | [M05](#m05-reference-manager) Reference manager | Separates what is new from what is merely still different |
| 5 | [L02](#l02-time-machine) Time machine | SECOM has real timestamps, so nothing is invented |
| 6 | [L06](#l06-planted-fault-laboratory) Planted fault laboratory | Needs no labels, so the few failures do not matter |
| 7 | [M06](#m06-signal-family-explorer) Signal family explorer | Ends the double counting of repeated signals |
| 8 | [M07](#m07-measurement-coverage-monitor) Measurement coverage monitor | Uses the 4.5% of values that are missing as evidence |
| 9 | [M11](#m11-evidence-ledger) Evidence ledger | The material already exists |
| 10 | [S01](#s01-a-usual-range-without-hindsight) A usual range without hindsight | Fixes the one look-ahead found in this audit |

## Features that need other data

| Feature | Data needed | What SECOM can still show |
|---|---|---|
| [L12](#l12-measurement-system-study) Measurement system study | Repeated measurements of the same parts by several people or gauges | Nothing. Synthetic studies only |
| [L13](#l13-capability-and-tolerance-view) Capability and tolerance view | Named signals with tolerances, from a process that is steady | Why capability means nothing while a process keeps shifting |
| [L14](#l14-part-history-and-traceability) Part history and traceability | Batch, machine, tool, operator shift and material for each part | Nothing. SECOM has no identities |
| [X05](#x05-guided-experiment-loop) Guided experiment loop | A process whose settings may be changed, with hard limits | Nothing. Use the virtual factory ([X02](#x02-virtual-factory)) |
| [X11](#x11-fleet-view) Fleet view | Several comparable lines with shared signal definitions | Nothing. Simulated lines only |
| [X13](#x13-shared-learning-without-shared-data) Shared learning without shared data | Several companies and a legal agreement | The mechanics only |
| [X04](#x04-sealed-prediction-registry) Sealed prediction registry | New production arriving after a forecast is sealed | The mechanics, on simulated streams |
| [L15](#l15-live-connection) Live connection | A running line or a data historian | Replaying SECOM as if live |
| [L07](#l07-investigation-workbench) Investigation workbench | Process knowledge, maintenance logs and real decisions | The workflow, with examples labelled as examples |
| [X08](#x08-process-memory) Process memory | Years of closed investigations | Finding similar events |
| [L09](#l09-adaptation-study) Adaptation study | Later production with at least several hundred failures | The method, which will probably end in "cannot tell" |
| [L10](#l10-a-model-that-can-decline) A model that can decline | Enough failures among declined and accepted parts to compare them | Which parts are unlike the training data |
| [M14](#m14-how-sure-is-this-score) How sure is this score? | Enough later failures to check the ranges | How unstable the ranks are |
| [L11](#l11-experiment-planner) Experiment planner | Factors that can be set, and a response | Nothing. Planning itself needs no data |
| [X09](#x09-causal-readiness-studio) Causal readiness studio | Interventions, or recorded causes such as maintenance and settings | Why each causal question cannot be answered |
| [L18](#l18-measure-less-know-the-same) Measure less, know the same | The cost or time of each measurement | Which signals repeat others |
| [M19](#m19-alert-rules-and-daily-digest) Alert rules and daily digest | Live data | How often a rule would have fired |
| [X02](#x02-virtual-factory) Virtual factory | Expert review, to resemble any real process | Realistic correlations, gaps and noise |
| [X03](#x03-quality-gym) Quality gym | None beyond the simulator. Real cases would make it richer | A round without a reveal |

### The most useful dataset to ask for

One real line, with these in order of importance:

1. **More failures.** At least 100 in parts made after the model is fixed. 300 or more to detect weak effects.
2. **Named signals** with units and tolerances.
3. **A maintenance and change log.** This is the cheapest item, and turns a dated change into an explanation worth checking.
4. **Batch, machine, tool and material** for each part.
5. **Failure types,** since different failures have different origins.
6. **Two times for each part:** when it was made, and when its result became known.

### Public data worth considering

Licences were read on 2026-12-17. Contents need a proper look before any is adopted.

| Dataset | Licence | Could test | Caution |
|---|---|---|---|
| [Tennessee Eastman simulation data](https://doi.org/10.7910/DVN/6C3JR1) | Public domain | Detectors, with known faults ([L06](#l06-planted-fault-laboratory), [L08](#l08-detector-league)) | Simulated chemical process |
| [Steel Plates Faults](https://archive.ics.uci.edu/dataset/198) | CC BY 4.0 | Loading a second dataset ([L05](#l05-bring-your-own-data)) | Check for real timestamps. Monitoring needs them |
| [Gas Sensor Array Drift](https://archive.ics.uci.edu/dataset/224) | CC BY 4.0 | Drift methods | Laboratory sensors, not production |
| [MetroPT-3](https://archive.ics.uci.edu/dataset/791) | CC BY 4.0 | Live replay ([L15](#l15-live-connection)) | Equipment condition, not part quality |
| [AI4I 2020](https://archive.ics.uci.edu/dataset/601) | CC BY 4.0 | Interface with named signals | Synthetic. Label it so |

## Combinations that make a product upgrade

| Upgrade | Built from | What it becomes |
|---|---|---|
| **Change intelligence** | [S14](#s14-split-a-shift-into-readings-and-measuring), [M01](#m01-onset-finder), [M06](#m06-signal-family-explorer), [M07](#m07-measurement-coverage-monitor), [L01](#l01-change-events) | "Three things changed this month", instead of 264 shifts |
| **The time machine** | [S01](#s01-a-usual-range-without-hindsight), [M05](#m05-reference-manager), [L02](#l02-time-machine), [M19](#m19-alert-rules-and-daily-digest) | A monitoring product that can prove what it would have said |
| **The evidence engine** | [M11](#m11-evidence-ledger), [M12](#m12-how-much-data-would-settle-it), [M17](#m17-fool-yourself), [X01](#x01-the-sceptic) | Claims that carry their own cross-examination |
| **The quality workbench** | [M02](#m02-control-chart-workbench), [M08](#m08-compare-two-parts), [M10](#m10-notes-and-findings), [L07](#l07-investigation-workbench), [L16](#l16-report-studio) | Where an engineer works a problem from signal to report |
| **Proven monitoring** | [M03](#m03-alarm-budget), [L03](#l03-multivariate-monitor-that-does-not-cry-wolf), [L06](#l06-planted-fault-laboratory), [L08](#l08-detector-league) | Alarms with a measured false rate and a known blind spot |
| **The open platform** | [S10](#s10-data-quality-panel), [L05](#l05-bring-your-own-data), [X10](#x10-plug-in-workshop), [X12](#x12-validation-dossier) | A tool for any table of parts, with a validation file |
| **The virtual factory** | [L02](#l02-time-machine), [X02](#x02-virtual-factory), [X03](#x03-quality-gym), [X05](#x05-guided-experiment-loop) | A place to practise, teach and test with a known truth |
| **The decision room** | [S17](#s17-compare-saved-scenarios), [S18](#s18-inspections-that-miss-things), [M18](#m18-inspection-policy-explorer), [L11](#l11-experiment-planner) | From "is it worth inspecting?" to "which trial would settle it?" |

If only one is built, choose **change intelligence**. If two, add **the evidence engine**. Together they say something few quality tools say: what changed, and how far to believe it.

## From v1.0.0 to a premium product

Each version stands on its own and can be the last.

| Version | Theme | Features | Done when |
|---|---|---|---|
| **v1.1** | Clear and connected | [S01](#s01-a-usual-range-without-hindsight), [S02](#s02-find-and-browse-any-part), [S03](#s03-open-a-part-from-its-dot), [S05](#s05-signal-family-badge), [S06](#s06-cite-this-figure), [S10](#s10-data-quality-panel), [S13](#s13-one-page-period-report), [S14](#s14-split-a-shift-into-readings-and-measuring), [S20](#s20-a-first-start-you-can-watch) | Any part can be reached by clicking. No part is judged by later parts unless the user asks |
| **v1.2** | Evidence on screen | [S18](#s18-inspections-that-miss-things), [M05](#m05-reference-manager), [M11](#m11-evidence-ledger), [M12](#m12-how-much-data-would-settle-it), [M16](#m16-drift-map), [M17](#m17-fool-yourself) | Every claim on screen leads to its test. Expected counts exist for each reference |
| **v1.5** | When did it change? | [M01](#m01-onset-finder), [M06](#m06-signal-family-explorer), [M07](#m07-measurement-coverage-monitor), [L01](#l01-change-events) | Planted changes are dated within a stated error. Stretches with nothing planted give few false events |
| **v2.0** | The time machine | [M02](#m02-control-chart-workbench), [M03](#m03-alarm-budget), [M10](#m10-notes-and-findings), [L02](#l02-time-machine), [L06](#l06-planted-fault-laboratory) | Altering later data changes no earlier answer. False alarms match the budget on unseen stretches |
| **v2.5** | The evidence engine | [L03](#l03-multivariate-monitor-that-does-not-cry-wolf), [L08](#l08-detector-league), [X01](#x01-the-sceptic) | The sceptic rejects planted false claims at a known rate. [L03](#l03-multivariate-monitor-that-does-not-cry-wolf) ships only if its false alarm rate holds |
| **v3.0** | An open platform | [L05](#l05-bring-your-own-data), [L07](#l07-investigation-workbench), [L11](#l11-experiment-planner), [L16](#l16-report-studio) | SECOM, loaded through the general route, gives exactly the v1.0.0 results. A second public dataset works without code changes |
| **v4.0** | The virtual factory | [X02](#x02-virtual-factory), [X03](#x03-quality-gym) | The product finds most planted causes of change, and the misses are published |

**Once real data exists:** [L12](#l12-measurement-system-study), [L13](#l13-capability-and-tolerance-view), [L14](#l14-part-history-and-traceability), [L15](#l15-live-connection), then [X04](#x04-sealed-prediction-registry), [X08](#x08-process-memory) and [X11](#x11-fleet-view).

**Decisions this path would need from you**

| Decision | Before |
|---|---|
| Events, not signal counts, as the headline of the Overview | v1.5 |
| Whether to replace today's shift method, if [L08](#l08-detector-league) finds a better one | v2.5 |
| Supporting other datasets, which changes the architecture | v3.0 |
| Sign-in and shared use, which reopens D-014 | [L17](#l17-people-roles-and-audit-trail) |
| Any new model analysis: [M14](#m14-how-sure-is-this-score), [L09](#l09-adaptation-study), [L10](#l10-a-model-that-can-decline) | Each one |
| A language model, with its cost and privacy | [X06](#x06-investigation-assistant-with-receipts) |

**Rules that should survive every version**

1. Nothing on screen uses later knowledge unless it says so.
2. Every new detector publishes its false alarm rate on unseen stretches before it ships.
3. Plans are committed before they are run, and failed checks stay visible.
4. SECOM's holdout is never scored again.
5. "Cause" is a word for people's notes, never for the product's conclusions.

## Strongest recommendations

1. **Start with v1.1.** It is nine small features, and repairs the most important gaps found here. [S14](#s14-split-a-shift-into-readings-and-measuring) and [S01](#s01-a-usual-range-without-hindsight) matter most.
2. **Then go straight for [L01](#l01-change-events).** It changes the answer to "what does this product tell me?" more than anything else.
3. **Build [L02](#l02-time-machine) and [X01](#x01-the-sceptic) as the signature features.** They fit this project's history better than any other, and few portfolios have anything like them.
4. **Treat [L05](#l05-bring-your-own-data) as the turning point.** Before it, depth on SECOM pays. After it, breadth does. Doing it too early would spread thin work over many datasets.
5. **Choose [L06](#l06-planted-fault-laboratory) before any new detector.** Without it, a better-looking method cannot be told from a better one.

**Leave for later, or leave out**

- **A better failure model.** On SECOM no improvement can be confirmed.
- **[X06](#x06-investigation-assistant-with-receipts), the assistant,** until [L01](#l01-change-events) and [X01](#x01-the-sceptic) give it something sound to say.
- **[X11](#x11-fleet-view) and [X13](#x13-shared-learning-without-shared-data)** without real partners.
- **[L17](#l17-people-roles-and-audit-trail)** until a second person uses the product.
- **Anything called a digital twin** of the SECOM line. There is no physical knowledge to build one from.

> McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Semiconductor production data, not aerospace data.
