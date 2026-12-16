# Data dictionary

Status: researched from the UCI page on 2026-12-17. The data has **not** been downloaded, so nothing here is measured yet. Batch 2 replaces these figures with measured ones.

## Dataset

[SECOM](https://archive.ics.uci.edu/dataset/179/secom), UCI Machine Learning Repository, donated 2008. Sensor and process measurements from a semiconductor production line, with the result of in-house line testing.

| Item | Value reported by UCI |
|---|---|
| Examples | 1,567, each a single production entity ("part" in this project) |
| Features | 591, real-valued, anonymised |
| Failures | 104 (6.6%) |
| Labels | -1 = pass, 1 = fail |
| Time | One date and time per part, for the test point |
| Missing values | Yes, written as `NaN`, varying by feature |
| Licence | CC BY 4.0 |
| Download | 1.9 MB zip |

| File | Contents |
|---|---|
| `secom.data` | Space-separated measurements, one part per line, no header |
| `secom_labels.data` | Label and timestamp per part |
| `secom.names` | Description |

### To confirm in Batch 2

- The exact column count. UCI says 591, but some users of the data report 590; the timestamp or label may be counted.
- The timestamp format, especially whether the day comes first, and the period covered.
- That rows in the two files align. They share no identifier, only their order.
- Constant, duplicate and mostly empty columns.

### Names used in this project

| Name | Meaning |
|---|---|
| `part_id` | Row number in the source file. We assign it; it is not a real serial number |
| `S001`, `S002`, ... | Column position in `secom.data`. A position, not a description |
| `failed` | True when the label is 1 |
| `tested_at` | Timestamp from the labels file |

## Limits

- **104 failures is few.** Every metric carries wide uncertainty, and a time-ordered holdout may contain only about 20 failures. Results are always shown with intervals.
- **No line, station, machine, product or defect type.** None may be implied, including from the order of the columns.
- **Semiconductors, not aerospace.** The methods carry over to other precision manufacturing. The findings do not.
- Reference point: UCI lists simple baselines with 40 selected features and 10-fold cross-validation, at a balanced error rate of 33.5% to 40.1%, where 50% is chance. The signal is real but weak.

## Licence and credit

CC BY 4.0 allows sharing and adapting for any purpose with credit, so the public demo can use the real data. The README and the app's About panel must show:

> McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. Licensed under CC BY 4.0.

State any changes made to the data, such as renamed columns. Raw files stay out of Git because a verified download is reproducible, not for licence reasons.

## Synthetic fixture

A small generated dataset with a planted signal, used only in automated tests. Nothing about model quality is ever based on it.

## Dataset considered and not used

[Bosch Production Line Performance](https://www.kaggle.com/competitions/bosch-production-line-performance) has about 1.18 million parts, 4 lines and 51 stations. Its [rules](https://www.kaggle.com/competitions/bosch-production-line-performance/rules) limit use to the purpose and duration of a competition that closed in 2016, and forbid redistribution. See D-003 in [DECISIONS.md](DECISIONS.md).
