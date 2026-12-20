# Case study

How a project that set out to predict failures found that it could not, and what it became instead.

An independent portfolio project on public semiconductor data. It is not affiliated with, commissioned by or endorsed by the SECOM authors, UCI or Rangsons Aerospace, and it is not aerospace data.

## The problem

A production line records hundreds of measurements on every part, yet few parts fail and the reason is seldom obvious. Two questions matter: which parts deserve a closer look, and what has changed on the line?

[SECOM](DATA_DICTIONARY.md) is a fair test of both. It holds 590 anonymous signals for 1,567 parts made over three months in 2008, and 104 of those parts failed.

## What made it hard

**Time was the strongest predictor.** More than half of the failures fall in the first third of the parts. Knowing only *when* a part was made gives an AUC of 0.64, without a single measurement. Any signal that drifts therefore looks predictive. One, S104, fell from an AUC of 0.65 to 0.50 once parts were compared only with others from the same period.

**There were few failures to learn from.** With 104, every honest result comes with a wide interval.

## Approach

1. **Decide the rules first.** The measures, the criteria for going ahead and the meaning of the final test were committed before the results they would judge.
2. **Give time a fair chance to explain everything.** A baseline that knows only the date had to be beaten, and results were also measured within time periods.
3. **Keep the future sealed.** The latest 392 parts were set aside and scored once, at the end.

## Result: the model

LightGBM was the only one of three candidates to meet every criterion, two of them narrowly.

| Tested on | ROC-AUC within periods | Failures |
|---|---|---|
| Development, parts shuffled | 0.644 (0.581 to 0.708) | 80 |
| Two later windows | 0.584 (0.424 to 0.729) | 22 |
| Final holdout | 0.533 (0.415 to 0.646) | 24 |

0.5 is chance. On the holdout, inspecting the riskiest 20% of parts would have found 4 of the 24 failures. Picking at random would find about 5.

A simpler model scored higher on that final test. It was not adopted: it had failed the criteria, and choosing by the final test would have made the test meaningless.

![The model screen: skill in development, and intervals that include chance afterwards](images/model.png)

## Result: the process

What did hold up was how much the line kept changing.

- Between 147 and 264 signals shifted in every period, compared with everything before it. Neighbouring parts are alike, so some shifts are always expected. Even so, scattered stretches of the same length would give about 17 to 31.
- In the last period, 90 of the 264 shifts came with a signal being measured much more or less often than before. That is a change in measuring, not only in the process, and the screen says so.

What did not hold up was the hope of naming signals to watch. Eight signals read higher in failed parts early on. In the 471 parts made afterwards, that difference was gone: an average AUC of 0.506 (0.440 to 0.576). The screens show those signals as history, with that result beside them.

## The decision

The product was repositioned around what the evidence supports: **monitoring the process**. Risk scores stayed, marked as an experiment. Every screen that shows one also shows the holdout result, on the page itself. The reasoning is in [D-013](DECISIONS.md).

![The overview: failure rate by period, how many signals shifted, and the dates that stand out](images/overview.png)

## What was added after version 1.0.0

With prediction settled as far as this data allows, the next question was how to make the monitoring more useful without claiming more. These answers hold for this record only.

- **When did it change?** Two dates stand out, around 13 August and 4 September, because more groups of signals changed together than chance would gather. The first only just passes. The failure rate fell around 21 August, from 14.5% to 4.4%, though the date could lie anywhere from 5 to 29 August. Nothing here connects the dates to the failures.
- **Is there a better detector?** Six methods looked for the same planted faults at the same false alarm rate. None beat the one in use in most of the cases that count, so it stayed.
- **Would refitting the model have helped?** On later development parts, no way of refitting could be told apart from never refitting. There were 22 failures to judge by.
- **Can the method be practised where the truth is known?** A virtual factory and a quality gym hide a fault, then reveal it. Both are marked Synthetic and resemble no real plant.

![The changes screen: how many signals changed along the record, with two dates marked](images/changes.png)

The project's own claims became a screen too. Ten are listed with the test that decided each: two held, four did not, one is not settled, and three are only observations. The ones that failed stay in the list.

![The claims screen: each claim with its result, its test and what followed](images/claims.png)

Of the 75 features proposed for this stage, 65 are built, six work only on synthetic or user data, and four are foundations with the missing part named. [FEATURE_STATUS.md](FEATURE_STATUS.md) lists them all. They have not been released as a new version.

## What went wrong on the way

| Mistake | How it was found | What changed |
|---|---|---|
| The significance test made every model look too good. Even a model that ignores the signals got p = 0.010 | A rehearsal on synthetic data, before the real run | The test now shuffles signals between parts. That model gets exactly 1 |
| A rule fixed in advance was softened while writing up the results | Rereading the original | The original was restored, and the code now enforces it |
| Signals were presented as linked to failure, and the write-up said the links had persisted | A check planned before it was run, on parts not used to find them | Every screen and document now says that they did not last |
| Development results of one version of the model were set beside the holdout result of another | Rereading the calibration step: it changes how parts are ranked | Both now describe the calibrated model |
| The largest shifts were presented as process changes, when many were changes in measuring | Looking at the finished screen with real data | The screen shows how often each signal was measured, before and now |
| With reduced motion switched on, every chart was drawn in one wrong colour | Looking at screenshots. All tests had passed | A test that reads the colours actually drawn |
| A browser test passed only because a real API happened to be running | CI, which had none | No browser test can reach a real API by accident |
| The plan for comparing six detectors was not committed before its results were read | Noticing that a style check had refused the commit | The lapse is stated beside the result. A plan must now be in the log before a run starts |
| Moved to an older scikit-learn for the online demo, the model loaded without complaint and gave risks near 49% where the real ones are near 4% | Comparing scores before building on them | Every build compares the browser's answers with the real ones, and stops if they differ |
| Content loading above a button moved it, so a press on "Delete" could miss | One failed CI run, in one browser | Space is reserved at the measured height, and a test holds the answer back to check |

## How it is built

| Layer | Choice |
|---|---|
| Data and models | Python 3.14, pandas, scikit-learn, LightGBM, SHAP |
| Service | FastAPI and PostgreSQL 18 |
| Interface | React 19, TypeScript, ECharts, with its own design |
| Delivery | One Docker command, for one computer, and an [online demo](HOSTING.md) that runs the same Python code in the visitor's browser |

- The same feature code trains and serves. The API's answer for a part equals the stored one.
- The container rebuilds the published model, and its answers equal the development ones to 14 digits.
- CI starts the finished product from empty and uses its main screens in three browser engines, with the real data. The other screens are tested with prepared answers.

## Limits

- One line, three months, 2008. Nothing here transfers to another process without new data.
- The holdout has been used. No new model can be confirmed on SECOM.
- With 24 failures in the final test, bad luck cannot be ruled out. The model was not shown to work, which is not the same as being shown useless.
- The signals are anonymous, so nothing here says what to adjust on a machine.
- The interface has not been tested with a real screen reader, or on a Mac. Firefox and the engine behind Safari are tested automatically.

## What would come next

- **New data from a real line,** with named signals and more failures. Nothing else could settle whether prediction is possible.
- **A fair test of refitting,** since the process never settles. The study above had too few failures to tell, and only data nobody has looked at could.

## Sources

| Claim | Where it comes from |
|---|---|
| Model results | [results](results/), summarised in the [model card](MODEL_CARD.md) |
| Links to time | [Exploratory findings](EDA_FINDINGS.md) |
| Shifts, and differences that did not last | [Analytics](ANALYTICS.md#harder-questions) |
| Dates, detectors and refitting | [Analytics](ANALYTICS.md#when-did-it-change), and the records of the [detectors](results/league.json) and of [refitting](results/adaptation.json) |
| Mistakes and fixes | [Progress](PROGRESS.md) |

`tests/test_claims.py` fails if a figure about the model or the links quoted here or in the README stops matching the stored results.

> McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
