# Data dictionary

Status: measured from the downloaded files on 2026-12-17 (Batch 2). `uv run pytest -m secom` checks the main figures against the real data.

## Dataset

[SECOM](https://archive.ics.uci.edu/dataset/179/secom), UCI Machine Learning Repository, donated 2008. Sensor and process measurements from a semiconductor production line, with the result of in-house line testing.

| Item | Measured | Note |
|---|---|---|
| Parts | 1,567 | Matches UCI |
| Signals | **590** | UCI says 591. The files hold 590 measurements, so UCI probably counts one column from the labels file |
| Failures | 104 (6.6%) | Matches UCI |
| Period | 19 July to 17 October 2008 | Dates are day-first: `19/07/2008` allows no other reading |
| Order | Already in time order | 33 parts share a timestamp with the part before |
| Licence | CC BY 4.0 | |

| File in the archive | Contents |
|---|---|
| `secom.data` | Space-separated measurements, one part per line, no header |
| `secom_labels.data` | Label (-1 pass, 1 fail) and timestamp per part |
| `secom.names` | Description |

### Build it

```powershell
uv run python -m mqi.data
```

This downloads the archive, rejects it unless its SHA-256 matches the one pinned in `src/mqi/data/acquire.py`, validates the table, and writes `data/interim/parts.parquet`. If UCI is unavailable, pass a copy with `--from-file secom.zip`.

### Failures over time

Failures are far more common early in the period.

| Parts, in time order | Failures | Rate |
|---|---|---|
| First third (523) | 61 | 11.7% |
| Second third (522) | 16 | 3.1% |
| Last third (522) | 27 | 5.2% |

Knowing only that earlier parts fail more gives an AUC of 0.64, without using a single measurement. Any signal that merely drifts over time could therefore look predictive on shuffled data. D-012 in [DECISIONS.md](DECISIONS.md) deals with this.

### Signal quality

| Property | Signals |
|---|---|
| Constant, so carry no information | 116 |
| Some values missing | 538 |
| More than 50% missing | 28 |
| More than 80% missing | 8 |
| Exact duplicates among signals that vary | 0 |

Overall 4.5% of values are missing, and no part is complete. Nothing has been removed: that is decided in Batch 6.

### Validation

Every build is checked before the table is written. An error stops the build. A warning is reported and left for a person to judge, because the signals are anonymised and what looks odd may be normal.

| Severity | Rule |
|---|---|
| Error | Columns, order and types match the contract; `part_id` is unique; times and results are present; no infinite values |
| Error | Both passed and failed parts exist |
| Error | Parts are in time order, since row order is what links the two source files |
| Error | Every part has at least one measurement |
| Warning | Parts missing more than 20% of their measurements |
| Warning | Gaps of more than a day between parts |
| Warning | Signals that are constant, empty, mostly empty, or exact copies |

SECOM passes with no errors and four warnings:

- 3 parts lack more than 20% of their measurements. All are among the last six parts, so the end of the data may be less complete.
- 7 gaps of more than a day, the longest 49 hours. The reason is unknown.
- 116 signals never change.
- 28 signals are missing for more than half of the parts.

### Do the rows of the two files line up?

They share no identifier, so this cannot be proved. The evidence supports it:

- Both files have 1,567 rows.
- Links between signals and failures are strongest with the files as given, compared with shifting one file by 1 to 30 rows either way. Only the first 75% of parts were used, to leave the later ones unseen.
- A second test, comparing changes between neighbouring parts with the time between them, was inconclusive.

### Names used in this project

| Name | Meaning |
|---|---|
| `part_id` | Row number in the source file. We assign it; it is not a real serial number |
| `S001`, `S002`, ... | Column position in `secom.data`. A position, not a description |
| `failed` | True when the label is 1 |
| `tested_at` | Timestamp from the labels file |

## Limits

- **104 failures is few.** Every metric carries wide uncertainty, and the latest 20% of parts contain only 17 failures. Results are always shown with intervals.
- **The failure rate is not stable.** It fell by about three quarters between the first and second thirds. The files do not say why.
- **No line, station, machine, product or defect type.** None may be implied, including from the order of the columns.
- **Semiconductors, not aerospace.** The methods carry over to other precision manufacturing. The findings do not.
- Reference point: UCI lists simple baselines with 40 selected features and 10-fold cross-validation, at a balanced error rate of 33.5% to 40.1%, where 50% is chance. The signal is real but weak.

## Licence and credit

CC BY 4.0 allows sharing and adapting for any purpose with credit, so the public demo can use the real data. The README and the app's About panel must show:

> McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C54305. Licensed under CC BY 4.0.

State any changes made to the data, such as renamed columns. Raw files stay out of Git because a verified download is reproducible, not for licence reasons.

## Synthetic fixture

`mqi.data.synthetic` generates parts with the same layout and known planted properties: one predictive signal, one that only drifts, and constant, sparse and duplicate ones. It is used only in automated tests. Nothing about model quality is ever based on it.

## Dataset considered and not used

[Bosch Production Line Performance](https://www.kaggle.com/competitions/bosch-production-line-performance) has about 1.18 million parts, 4 lines and 51 stations. Its [rules](https://www.kaggle.com/competitions/bosch-production-line-performance/rules) limit use to the purpose and duration of a competition that closed in 2016, and forbid redistribution. See D-003 in [DECISIONS.md](DECISIONS.md).
