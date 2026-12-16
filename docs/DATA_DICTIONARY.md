# Data dictionary

Status: researched from public pages on 2026-12-17. The data has **not** been downloaded, so nothing here is measured yet. Batch 2 replaces the "reported" figures with measured ones.

## Primary dataset

[Bosch Production Line Performance](https://www.kaggle.com/competitions/bosch-production-line-performance/data), Kaggle, 2016.

| Item | Value | Source |
|---|---|---|
| Availability | Still listed; late submission still open | Kaggle page |
| Access | Kaggle account, sign-in and acceptance of the rules | Kaggle page |
| Download | 7 zip files, 729.35 MB | Kaggle page |
| Uncompressed | About 14.3 GB | [arXiv 1701.00705](https://arxiv.org/abs/1701.00705) |
| Training parts | 1,183,747 or 1,184,687: **sources disagree** | [arXiv 2407.01644](https://arxiv.org/abs/2407.01644) (search extract), arXiv 1701.00705 |
| Features | 968 numeric, 2,140 categorical, about 1,156 date | arXiv 1701.00705 |
| Layout | 4 lines (L0 to L3), 51 stations | arXiv 1701.00705 |
| Failure rate | Under 1% | arXiv 1701.00705 |
| Filled cells | About 5% numeric, 1% categorical, 7% date | Search extract, unverified |

### Files

| File | Contents |
|---|---|
| `train_numeric.csv` | `Id`, numeric features, `Response` |
| `train_categorical.csv` | `Id`, categorical features |
| `train_date.csv` | `Id`, timestamps |
| `test_*.csv` | The same three without `Response` |
| `sample_submission.csv` | Submission format |

### Columns

| Pattern | Meaning |
|---|---|
| `Id` | Unique part |
| `L3_S36_F3939` | Line 3, station 36, feature 3939 |
| `L0_S0_D1` | When `L0_S0_F0` was recorded. The number is the previous feature's number plus one |
| `Response` | 1 = failed quality control |

### Limits

- Features are anonymised, with no units, machine names or product names.
- Timestamps are relative. A published analysis infers that 0.01 is about 6 minutes and the span is about 102 weeks. That is an inference, not Bosch documentation, so the UI must not show calendar dates.
- A missing value usually means the part did not visit that station. Missingness is information and is not to be imputed away blindly.
- The test files have no labels, so every reported metric comes from splits of the training files.
- Published scores for scale: one paper reports XGBoost at AUC 0.718 and public-leaderboard MCC 0.215, rising to 0.407 with time features. An 8th-place entry reports MCC 0.509. Top entries are widely understood to exploit record ordering, which would not be available in real use.

## Licence limits

The data is "Subject to Competition Rules" ([rules](https://www.kaggle.com/competitions/bosch-production-line-performance/rules)), not an open licence. In summary:

- Participants may use the data only for the purpose and duration of the competition, unless the site permits otherwise.
- Nobody may publish or pass the data to people who have not accepted the rules.
- Code may be shared publicly, and is then treated as MIT-licensed. Sharing it *privately* outside a team is not allowed.
- Participants must be over 18.

The competition closed in November 2016, yet Kaggle still serves the data and accepts late submissions. Whether portfolio use is covered is therefore **unclear**. This is a reading of the rules, not legal advice. The decision is the project owner's: D-003 in [DECISIONS.md](DECISIONS.md).

Controls that apply whatever is decided:

- Data, row-level extracts and per-part predictions stay on the local machine.
- The repository holds code, aggregate metrics and charts only.
- Tests, CI and the public demo use synthetic data.

## Synthetic dataset (Batch 2)

Generated from a written specification with the same column naming and similar sparsity. It is not sampled from, or fitted to, Bosch rows. It is always labelled "Synthetic", and no model quality claim is ever based on it.

## Fallback dataset

[UCI SECOM](https://archive.ics.uci.edu/dataset/179/secom), semiconductor manufacturing, **CC BY 4.0**: 1,567 examples, 591 features, 104 failures, timestamps, missing values.

It can be published freely, but it is small and has no line or station structure, so the line explorer would have no real data behind it.
