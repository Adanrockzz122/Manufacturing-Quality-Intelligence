# Exploratory findings

From `notebooks/01_exploration.ipynb`, run on 2026-12-17. Data: SECOM (McCann & Johnston, 2008, CC BY 4.0).

**Scope.** Only the earliest 70% of parts were used: 1,096 parts, 78 failures, up to 26 September 2008. Every holdout size under discussion (D-012) falls in the part left unseen. Batch 2 did look at failure *counts* for the whole period, and at 75% of parts for its row-alignment check.

**Summary.** There is a real but modest link between a few signals and failure. Most of the apparent links are caused by time instead.

## 1. The failure rate fell sharply in late August

![Weekly failure rate with intervals](images/failure_rate_by_week.png)

- **Evidence:** 58 of 449 parts failed before 25 August (12.9%, interval 10.1% to 16.3%). After that, 20 of 647 did (3.1%, interval 2.0% to 4.7%).
- **Uncertainty:** the fall is far larger than chance. The first three weeks have few parts, so their individual rates are very uncertain. The files do not give a reason.
- **Effect on modelling:** time must be treated as a rival explanation for everything else.

## 2. Most links between signals and failure are really links to time

![Signal effects with and without allowing for time](images/signal_effects.png)

- **Evidence:** 19 of 468 varying signals look related to failure. When parts are compared only with others from the same period, 8 do, and only 6 of the original 19 are among them. S104 falls from an AUC of 0.65 to 0.50.
- **Uncertainty:** q-values keep the expected share of false finds at 5%. Changing the number of periods from 5 to 20 leaves 7 or 8 signals.
- **Effect on modelling:** shuffled cross-validation would reward signals such as S104. This supports the changes proposed in D-012.

## 3. Some signals do carry information

> **Later check:** this did not last. In the parts made after these, the eight signals show no difference on average: AUC 0.506 (0.440 to 0.576). See [ANALYTICS.md](ANALYTICS.md#harder-questions).

- **Evidence:** S022, S060, S198, S206, S334, S342, S470 and S478. Each alone separates failed from passed parts with an AUC of 0.63 to 0.65 within periods.
- **They are about four separate signals, not eight.** S206, S342 and S478 move together, and so do S198, S334 and S470.
- **Uncertainty:** shuffling the results within periods 200 times never produced eight finds, and produced any find only 1.5% of the time. These AUCs are still optimistic, because they are the best of 468. Expect less on new parts.
- **Effect on modelling:** a small model is plausible. A large improvement over one signal is not guaranteed.

## 4. Many signals are redundant

- **Evidence:** at a rank correlation of 0.95 or more, 271 signals fall into 107 groups. Another 122 do not vary at all in this period, against 116 over the whole data.
- **Effect on modelling:** selection will choose almost arbitrarily within a group, so explanations should name groups. Batch 6 compares keeping one signal per group.

## 5. Most signals drift

- **Evidence:** 283 of 468 signals show some drift over time, 42 of them clearly (correlation above 0.3).
- **Effect on modelling:** a model trained on earlier parts may weaken on later ones. The expanding-window test measures this.

## 6. Missing values say little about failure

- **Evidence:** signals go missing together, in only 29 distinct patterns. Two patterns look related to failure, but neither does within periods (q of 0.45 and 0.61).
- **Uncertainty:** weak effects could be missed with 78 failures.
- **Effect on modelling:** missing-value indicators are worth one test in Batch 6, with low expectations.

## Split date

Failure counts alone favour holding out the latest 25%, from 29 September 2008: 392 parts with 24 failures. The reasoning is in D-012, which the owner accepted.
