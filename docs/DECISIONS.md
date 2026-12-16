# Decisions

One entry per decision. Newest last. Change a decision by adding an entry that supersedes it.

| ID | Decision | Status |
|---|---|---|
| D-001 | Build Project 4, Manufacturing Quality Intelligence Platform | Accepted (owner) |
| D-002 | One modular Python package plus one React app | Proposed |
| D-003 | Use SECOM as the dataset, instead of Bosch | Accepted (owner, 2026-12-17) |
| D-004 | Python 3.12 managed by uv | Proposed |
| D-005 | Trail-Code as code map and lessons store, wired to this repo only | Accepted |
| D-006 | No Repomix or Graphify | Accepted |
| D-007 | Trunk with short batch branches, merged without squashing | Proposed |
| D-008 | Judge models on time-ordered splits, always with intervals | Proposed |
| D-009 | Simplify the stack for a small dataset | Proposed |

## D-002: One package, one frontend

Training and serving must share feature code, or predictions drift from what was evaluated. One package (`mqi`) with enforced module boundaries gives that without the overhead of separate services. Alternatives: separate `backend/` and `ml/` projects (duplicated features or a third shared package), microservices (no scaling need).

## D-003: SECOM instead of Bosch

The original brief named Bosch Production Line Performance. Its competition rules make portfolio use unclear and forbid publishing the data. The owner chose SECOM, which is CC BY 4.0.

| Gained | Lost |
|---|---|
| Clear right to use and publish the data | Line and station analytics, which SECOM cannot support |
| A public demo on real data | Scale: 1,567 parts instead of about 1.18 million |
| Real dates | Precision: 104 failures mean wide intervals |
| A pipeline that runs in seconds | Large-data engineering as a portfolio theme |

The line explorer becomes a signal explorer. The portfolio strength moves from scale to rigour on small, noisy data.

## D-004: Python 3.12 with uv

The machine has Python 3.11.0. Current NumPy, scikit-learn and SHAP all require 3.12 or newer. uv installs 3.12 per user, beside 3.11, and gives one lockfile. Python 3.12 is chosen over newer versions because SHAP publishes a Windows wheel for it.

## D-005: Trail-Code

Already installed (0.30.5, current) and used in two other projects. It is wired with `--no-global`, so nothing in `~/.claude` changes and other projects are unaffected. Measurements and limits are in [WORKFLOW.md](WORKFLOW.md#trail-code). Review after Batch 3, when there is enough code to judge it. Remove it if it costs more than it saves.

## D-006: No Repomix or Graphify

Repomix packs a repository into one file for tools that cannot read the disk; Claude Code can. Graphify builds a code graph and hooks file reads, which duplicates Trail. Running both would add overhead to every tool call.

## D-007: Git workflow

`main` stays releasable. Each batch gets `batch/NN-name`, a pull request and a merge commit. Squashing would erase the logical commits that show how the work developed.

## D-008: Evaluation

Random splits mix parts made close together, which flatters a model if the process drifts. The main estimate therefore comes from expanding time windows, and the latest part of the timeline is a final holdout, scored once.

That holdout may hold only about 20 failures, too few for a firm conclusion alone. So the cross-validated result and its interval lead, and the holdout is a consistency check. Repeated stratified 10-fold results are also reported, only to compare with UCI's published baselines.

Feature selection happens inside each fold. With 591 features and 104 failures, selecting beforehand would produce convincing but false results.

## D-009: Simpler stack

SECOM fits in memory many times over, so tools chosen for Bosch's size go: Polars becomes pandas, and XGBoost is dropped because a second boosting library would add choices that 104 failures cannot separate. LightGBM stays as the one complex candidate.

PostgreSQL stays because the brief names it and it suits a multi-user product. SQLite would also cope at this size.
