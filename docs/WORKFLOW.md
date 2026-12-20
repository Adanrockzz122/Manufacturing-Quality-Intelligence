# Workflow

## Git

- `main` is always releasable. Work happens on `batch/NN-short-name`, one per batch.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `feat`, `fix`, `docs`, `test`, `build`, `ci`, `refactor`, `chore`. One logical change each, with checks passing.
- Open a pull request when the batch is complete. Merge with a merge commit, not a squash.
- No backdated, empty or padded commits.

## Approvals

Owner's standing policy since 2026-12-17: work through the roadmap without pausing between batches, and report at the end.

**No permission needed** within the approved scope: implementation choices, fixes, refactoring, tests, documentation, commits, pushes, pull requests, CI fixes, and merging when CI passes.

**Stop and ask** before:

- a major change to goals, architecture or methodology;
- a consequential change to the evaluation strategy or scientific assumptions;
- new costs, paid services or external commitments;
- destructive operations, or anything that risks the machine, data, credentials or other projects;
- a choice between materially different approaches with significant trade-offs.

When one of these comes up, explain the decision, recommend an option, and continue with work that does not depend on it.

## Publishing

1. Run every local check, including the real-data tests.
2. Back up the repository to a bundle outside the project folder.
3. Search the new commits for secrets, personal details, data files and binaries, and confirm the commit email.
4. Push the batch branch and open a pull request.
5. When CI passes on every job, merge with a merge commit. If it fails, fix the cause on the branch. Never bypass or weaken a check.
6. Update local `main`, then start the next batch.

## What goes where

| Information | Home |
|---|---|
| Rules for any change | [PROJECT_RULES.md](PROJECT_RULES.md) and [CONTRIBUTING.md](../CONTRIBUTING.md) |
| Decisions and their reasons | [DECISIONS.md](DECISIONS.md) |
| Batch status and results | [PROGRESS.md](PROGRESS.md) |
| Pitfalls discovered while coding | [LESSONS.md](LESSONS.md) |
| Settings of a personal editor or tool | Nowhere in this repository. List them in `.git/info/exclude` |

Never skip tests or the review of a diff to save time.
