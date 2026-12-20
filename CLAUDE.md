# Manufacturing Quality Intelligence

Monitors how a production process changes over time, and says how far each finding can be trusted. Independent portfolio project.
Status and next batch: the top of `docs/PROGRESS.md`.

## Rules that always apply

- Work through the roadmap batches in order without asking between them. Finish, test, publish and merge one before starting the next.
- Stop and ask only at the approval boundaries in `docs/WORKFLOW.md`. Keep going on work that does not depend on the answer.
- Never invent defect categories, signal meanings, stations, product identities or real costs. SECOM features are anonymised.
- SECOM is semiconductor data. Never present it as aerospace data, and keep its CC BY 4.0 credit visible.
- Use the best current stable technology. Installed versions never limit the project, and nothing is downgraded to suit them. Follow `docs/TECHNOLOGY.md` in every batch.
- Python is the project's own: run it through `uv run`, never the system Python. Node.js too: use `pnpm` in `frontend/`, never npm. Pin everything in lockfiles.
- The product leads with process monitoring (D-013). Risk scores are experimental and always shown beside the holdout result.
- Differences in failed parts are shown as history: always say that they did not last (D-015).
- Never promise model accuracy. Only 104 parts failed. Never quote a metric without its interval.
- Label synthetic data "Synthetic" and financial output "Simulated", in the UI, API and docs.
- Rangsons Aerospace is industry context only. Never imply endorsement, or access to its data.
- Never commit data files, models, secrets or `.env`.
- Report a test as passed only if it ran. Report incomplete work as incomplete.
- The project is finished and published. Never remove or weaken a feature, the scientific method, a published result, the online demo or the architecture without the owner's explicit approval. `CONTRIBUTING.md` lists what is protected.
- Ask before rewriting published commits, changing remotes or visibility, or installing anything system-wide.
- Commit with the GitHub no-reply address set in this repository's Git config, never a personal email.

## Starting a batch

1. Read the top entry of `docs/PROGRESS.md` and only that batch's section of `docs/IMPLEMENTATION_ROADMAP.md`.
2. Run `trail ask "<topic>"` for earlier learnings and code. Open files only where the answer points.
3. Branch from `main`: `batch/NN-short-name`.

## Finishing a batch

1. Run the checks below and read the full `git diff`.
2. Update `docs/PROGRESS.md`. Add to `docs/DECISIONS.md` only if a decision was made.
3. Save non-obvious lessons with `trail note`. Decisions belong in `docs/DECISIONS.md`, not in both.
4. Make logical Conventional Commits, then follow "Publishing" in `docs/WORKFLOW.md`.
5. Report once at the end of a run of batches, with exact results.

## Checks

- Everything that needs no real data or database: `uv run python scripts/check.py`
- Database tests: `uv run pytest -m database`
- Rebuild the dataset: `uv run python -m mqi.data`. Check facts about it: `uv run pytest -m secom`
- Interface: `pnpm --dir frontend check`, then `pnpm --dir frontend e2e`. Look at the screenshots in `frontend/test-results/` too.
- While working: `uv run pytest tests/<file>`, `uv run ruff check --fix .`
- Add a library: `uv add <name>`, then update `docs/TECHNOLOGY.md`. Never use pip.

## Where things are

Open these on demand, not up front:

- What is protected, and how to extend the project: `CONTRIBUTING.md`
- Facts for a resume or portfolio: `docs/PORTFOLIO_BRIEF.md`
- Scope: `docs/PROJECT_SPEC.md`
- Stack and module boundaries: `docs/ARCHITECTURE.md`. Endpoints: `docs/API.md`
- Versions, compatibility, hardware and upgrade policy: `docs/TECHNOLOGY.md`
- Dataset facts, limits and credit: `docs/DATA_DICTIONARY.md`
- Visual design: `docs/DESIGN.md`
- Test strategy and model evaluation: `docs/TESTING.md`
- Git, Trail and context workflow: `docs/WORKFLOW.md`
- Rebuilding results and running the database: `docs/RUNBOOK.md`
- The online demo: `docs/HOSTING.md`

## Compact instructions

Keep: current batch, files changed, failing tests, undecided questions. Drop: file listings and passing output.
