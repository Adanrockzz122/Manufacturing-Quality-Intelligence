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

![The overview: failure rate by period, and which signals shifted](images/overview.png)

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

## How it is built

| Layer | Choice |
|---|---|
| Data and models | Python 3.14, pandas, scikit-learn, LightGBM, SHAP |
| Service | FastAPI and PostgreSQL 18 |
| Interface | React 19, TypeScript, ECharts, with its own design |
| Delivery | One Docker command, for one computer |

- The same feature code trains and serves. The API's answer for a part equals the stored one.
- The container rebuilds the published model, and its answers equal the development ones to 14 digits.
- CI starts the finished product from empty and uses every screen in a real browser, with the real data.

## Limits

- One line, three months, 2008. Nothing here transfers to another process without new data.
- The holdout has been used. No new model can be confirmed on SECOM.
- With 24 failures in the final test, bad luck cannot be ruled out. The model was not shown to work, which is not the same as being shown useless.
- The signals are anonymous, so nothing here says what to adjust on a machine.
- The interface has not been tested with a real screen reader, or on a Mac. Firefox and the engine behind Safari are tested automatically.

## What would come next

- **New data from a real line,** with named signals and more failures. Nothing else could settle whether prediction is possible.
- **Retraining on a schedule,** since the process never settles. Its value could only be judged on data nobody has looked at.

## Sources

| Claim | Where it comes from |
|---|---|
| Model results | [results](results/), summarised in the [model card](MODEL_CARD.md) |
| Links to time | [Exploratory findings](EDA_FINDINGS.md) |
| Shifts, and differences that did not last | [Analytics](ANALYTICS.md#harder-questions) |
| Mistakes and fixes | [Progress](PROGRESS.md) |

`tests/test_claims.py` fails if a figure about the model or the links quoted here or in the README stops matching the stored results.

> McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
