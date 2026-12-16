# Decisions

One entry per decision. Newest last. Change a decision by adding an entry that supersedes it.

| ID | Decision | Status |
|---|---|---|
| D-001 | Build Project 4, Manufacturing Quality Intelligence Platform | Accepted (owner) |
| D-002 | One modular Python package plus one React app | Accepted (owner, 2026-12-17) |
| D-003 | Use SECOM as the dataset, instead of Bosch | Accepted (owner, 2026-12-17) |
| D-004 | Python 3.14 managed by uv | Accepted (owner, 2026-12-17) |
| D-005 | Trail-Code as code map and lessons store, wired to this repo only | Accepted |
| D-006 | No Repomix or Graphify | Accepted |
| D-007 | Trunk with short batch branches, merged without squashing | Accepted (owner, 2026-12-17) |
| D-008 | Compare models with repeated stratified validation; check them on later production | Accepted (owner, 2026-12-17) |
| D-009 | Simplify the stack for a small dataset | Accepted (owner, 2026-12-17) |
| D-010 | Best current stable technology, never limited by what is installed | Accepted (owner, 2026-12-17) |
| D-011 | GitHub: public, `Manufacturing-Quality-Intelligence`, no-reply commit email | Accepted (owner); publishing still needs approval |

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

## D-004: Python 3.14 with uv

An earlier draft chose 3.12, the oldest version the libraries accept. That version now receives security fixes only. The full set resolves identically on 3.12 to 3.15, so there is no reason to settle for it. 3.14 is preferred over the ten-week-old 3.15 for its maturity. Details are in [TECHNOLOGY.md](TECHNOLOGY.md).

## D-005: Trail-Code

Already installed (0.30.5, current) and used in two other projects. It is wired with `--no-global`, so nothing in `~/.claude` changes and other projects are unaffected. Measurements and limits are in [WORKFLOW.md](WORKFLOW.md#trail-code). Review after Batch 3, when there is enough code to judge it. Remove it if it costs more than it saves.

## D-006: No Repomix or Graphify

Repomix packs a repository into one file for tools that cannot read the disk; Claude Code can. Graphify builds a code graph and hooks file reads, which duplicates Trail. Running both would add overhead to every tool call.

## D-007: Git workflow

`main` stays releasable. Each batch gets `batch/NN-name`, a pull request and a merge commit. Squashing would erase the logical commits that show how the work developed.

## D-008: Evaluation

The full protocol is in [TESTING.md](TESTING.md#model-evaluation). Two questions need different tests:

- **Which model is better?** Repeated stratified validation uses the scarce failures most efficiently, so it decides.
- **Would it work on later production?** Only time-ordered tests can show this, because random splits hide drift. They can veto a model, but are too imprecise to rank models.

An earlier draft let the time-ordered results lead. The owner asked for robust, repeated stratified validation, and with 104 failures that is the better basis for comparison.

## D-009: Simpler stack

SECOM fits in memory many times over, so tools chosen for Bosch's size go: Polars becomes pandas, and XGBoost is dropped because a second boosting library would add choices that 104 failures cannot separate. LightGBM stays as the one complex candidate.

PostgreSQL stays because the brief names it and it suits a multi-user product. SQLite would also cope at this size.

## D-010: Technology standard

The owner's standing requirement. The policy, selected versions and evidence are in [TECHNOLOGY.md](TECHNOLOGY.md), which is also the place to record any exception.

## D-011: GitHub

The repository will be public. SECOM's CC BY 4.0 licence allows this with credit, which the README gives, and no data files are committed. Our own code is under the MIT licence, which does not cover SECOM.

Commits use the account's GitHub no-reply address. It was confirmed from commits that GitHub itself signed for the account, not worked out from the username.
