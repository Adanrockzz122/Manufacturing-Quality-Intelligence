# Testing strategy

## Now

| Check | Command |
|---|---|
| Repository hygiene | `python scripts/check_repo.py` |

It confirms the required documents exist, internal links resolve, every roadmap batch is complete, and no data, oversized files or recognisable secrets would be committed. Its secret patterns are a safety net, not a full scanner.

## Planned layers

| Layer | Tool | Covers | From |
|---|---|---|---|
| Unit | pytest | Transformations, metrics, simulator arithmetic | Batch 1 |
| Data contract | Pandera | Column names, types, ranges, row alignment | Batch 3 |
| Leakage | pytest | See below | Batch 5 |
| Model behaviour | pytest | Reproducibility, beats baseline on planted signal | Batch 5 |
| API | pytest, httpx | Contracts, errors, paging | Batch 11 |
| Database | pytest against PostgreSQL | Migrations, loader | Batch 10 |
| Component | Vitest | Logic and states | Batch 12 |
| End to end | Playwright with axe | Main journeys, accessibility | Batch 13 |

## Leakage tests

1. Shuffling the labels must drop performance to chance.
2. Every training timestamp must precede every holdout timestamp.
3. No feature may depend on the label, neighbouring rows or `part_id`.
4. Feature selection must run inside each fold. On pure noise, the pipeline must score at chance.
5. Features for one part must be identical whether computed alone or in a batch.

## Rules

- Unit tests use the synthetic fixture. A separate CI job runs the pipeline on SECOM, downloaded once, checked by checksum and cached.
- Coverage target: 85% on `features`, `models` and `analytics`. No target elsewhere.
- A bug fix starts with a failing test.
