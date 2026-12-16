# Decisions

One entry per decision. Newest last. Change a decision by adding an entry that supersedes it.

| ID | Decision | Status |
|---|---|---|
| D-001 | Build Project 4, Manufacturing Quality Intelligence Platform | Accepted (owner) |
| D-002 | One modular Python package plus one React app | Proposed |
| D-003 | How to use the Bosch dataset given its rules | **Open (owner)** |
| D-004 | Python 3.12 managed by uv | Proposed |
| D-005 | Trail-Code as code map and lessons store, wired to this repo only | Accepted |
| D-006 | No Repomix or Graphify | Accepted |
| D-007 | Trunk with short batch branches, merged without squashing | Proposed |
| D-008 | Evaluate on a time-ordered holdout; ban record-order features | Proposed |

## D-002: One package, one frontend

Training and serving must share feature code, or predictions drift from what was evaluated. One package (`mqi`) with enforced module boundaries gives that without the overhead of separate services. Alternatives: separate `backend/` and `ml/` projects (duplicated features or a third shared package), microservices (no scaling need).

## D-003: Bosch data use

Background is in [DATA_DICTIONARY.md](DATA_DICTIONARY.md#licence-limits). Options:

- **A (recommended).** Owner accepts the rules, uses the data locally, publishes only code and aggregate results, and runs the public demo on synthetic data. Leaves some ambiguity about use after the competition.
- **B.** As A, but first ask on the Kaggle forum or contact Bosch. Safest, with an unknown wait.
- **C.** Switch to SECOM. Clean licence, but loses the line and station analytics and the scale.

The pipeline is written against a schema contract, so changing later affects ingestion and the line explorer, not the rest.

## D-004: Python 3.12 with uv

The machine has Python 3.11.0. Current NumPy, scikit-learn, XGBoost and SHAP all require 3.12 or newer. uv installs 3.12 per user, beside 3.11, and gives one lockfile. Python 3.12 is chosen over newer versions because SHAP publishes a Windows wheel for it.

## D-005: Trail-Code

Already installed (0.30.5, current) and used in two other projects. It is wired with `--no-global`, so nothing in `~/.claude` changes and other projects are unaffected. Measurements and limits are in [WORKFLOW.md](WORKFLOW.md#trail-code). Review after Batch 3, when there is enough code to judge it. Remove it if it costs more than it saves.

## D-006: No Repomix or Graphify

Repomix packs a repository into one file for tools that cannot read the disk; Claude Code can. Graphify builds a code graph and hooks file reads, which duplicates Trail. Running both would add overhead to every tool call.

## D-007: Git workflow

`main` stays releasable. Each batch gets `batch/NN-name`, a pull request and a merge commit. Squashing would erase the logical commits that show how the work developed.

## D-008: Evaluation

Random splits put parts made minutes apart on both sides, which flatters the model. The last part of the timeline is held out instead. Features derived from neighbouring records or `Id` order are banned because they exploit how the file was assembled. Expect lower scores than the leaderboard, and say why.
