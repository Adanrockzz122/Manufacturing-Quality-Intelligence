# Commit ids in the stored results

Each result here names the commit of the code that made it. On 2026-12-20 a co-author line was removed from the messages of older commits. A commit's id is worked out from its message and its parents, so every id changed. The files, the author, the dates and the order of all commits stayed the same, which was checked commit by commit.

The results were not touched, so they still hold the ids of that time. This table leads from them to the same commits today. The screens and documents use the new ones, except where they show a stored record.

| Id in the result | The same commit now | Date | Commit | Results |
|---|---|---|---|---|
| `2602658d9bd8` | [`e73b2d7`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/e73b2d7b5b154c43c27eb8921732d530baf60948) | 2026-12-17 | feat: separate skill from timing in the evaluation | [logistic_regression](baselines/logistic_regression.json), [no_skill](baselines/no_skill.json), [random_forest](baselines/random_forest.json), [time_only](baselines/time_only.json) |
| `292b07958f55` | [`3f25cbc`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/3f25cbcacbdf8c3292a9660c62e8061096e9c832) | 2026-12-17 | feat: add configurable feature preparation and ablation | [ablation](ablation.json) |
| `04ff4b7de6f6` | [`c8a2393`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/c8a2393656bee493a02ecf8e1e1f2370187a77bd) | 2026-12-17 | feat: add candidate models and a pre-registered selection rule | [candidate_lightgbm](selection/candidate_lightgbm.json), [candidate_logistic_regression](selection/candidate_logistic_regression.json), [candidate_random_forest](selection/candidate_random_forest.json), [imbalance](selection/imbalance.json) |
| `59197c7cd17b` | [`64ff46b`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/64ff46b64406774351b6a67f20817cf549e7b83b) | 2026-12-17 | perf: drop the unused shuffle test from the calibration stage | [calibration](selection/calibration.json) |
| `b4c4c16f2a99` | [`1c48a15`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/1c48a1593ce05c64c1c90b8499dabbf087927293) | 2026-12-17 | docs: define how the holdout will be read before scoring it | [holdout](selection/holdout.json) |
| `da26669b960a` | [`bf7544b`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/bf7544bb0b354f7f95031820db747ed44d478662) | 2026-12-17 | feat: score and explain every later part | [explanations](selection/explanations.json) |
| `9c944c732559` | [`9801c50`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/9801c504e8a81f28d272e1b484aaabba0bd8b05e) | 2026-12-17 | feat: serve whether links lasted, and how many shifts to expect | [robustness](robustness.json) |
| `b3474c732ec6` | [`a22f749`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/a22f749b3eb6be7a7c6623ee4a543c0043e1ffd7) | 2026-12-18 | fix: explain that a rule needs a longer record | [league](league.json) |
| `a1b4e2672468` | [`5490f49`](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/commit/5490f49ddfdc9fb94f4e6a6cbc82c36804bb61f2) | 2026-12-18 | docs: plan two studies of the model before running them | [adaptation](adaptation.json), [uncertainty](uncertainty.json) |
