# Project rules

The standing rules for any change. [CONTRIBUTING.md](../CONTRIBUTING.md) says what is protected, where to find things, and how to run, test and extend the project.

## Rules that always apply

- Work in batches, as in the [roadmap](IMPLEMENTATION_ROADMAP.md). Finish, test, publish and merge one before starting the next.
- Stop and ask only at the approval boundaries in [WORKFLOW.md](WORKFLOW.md#approvals). Work that does not depend on the answer can go on.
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
2. Read [LESSONS.md](LESSONS.md) for what was learned about the same code.
3. Branch from `main`: `batch/NN-short-name`.

## Finishing a batch

1. Run the checks below and read the full `git diff`.
2. Update `docs/PROGRESS.md`. Add to `docs/DECISIONS.md` only if a decision was made.
3. Add a lesson that the code cannot tell to [LESSONS.md](LESSONS.md). Decisions belong in `docs/DECISIONS.md`, not in both.
4. Make logical Conventional Commits, then follow "Publishing" in `docs/WORKFLOW.md`.
5. Report exact results.

## Checks

- Everything that needs no real data or database: `uv run python scripts/check.py`
- Database tests: `uv run pytest -m database`
- Rebuild the dataset: `uv run python -m mqi.data`. Check facts about it: `uv run pytest -m secom`
- Interface: `pnpm --dir frontend check`, then `pnpm --dir frontend e2e`. Look at the screenshots in `frontend/test-results/` too.
- While working: `uv run pytest tests/<file>`, `uv run ruff check --fix .`
- Add a library: `uv add <name>`, then update `docs/TECHNOLOGY.md`. Never use pip.

## Python and models

- Fit anything learned (encoders, imputers, selectors, calibrators, thresholds) on training folds only.
- Never build features from the label, from neighbouring rows' labels, or from `part_id`.
- Prefer the simplest model whose result is within the uncertainty of the best one.
- Training and serving call the same feature code in `src/mqi/features`.
- Compare models with the repeated stratified protocol in `docs/TESTING.md`. Do not invent another split.
- The final holdout is scored once per release candidate, never used for tuning.
- Accuracy is not a success metric here. Report MCC, PR-AUC and recall at a fixed inspection budget, each with an interval.
- Use a GPU only where a measurement shows it helps. Every path must also run on a CPU.
- Set seeds explicitly, and write a run manifest for every model that gets quoted anywhere.
- Unit tests use the synthetic fixture. Never base a model-quality claim on it.

## Interface

- Follow `docs/DESIGN.md`. Use the tokens in `src/styles.css`, never a raw colour.
- Colour means distance from usual. Never colour a risk score, and never let colour carry meaning alone.
- Any screen with a risk score shows `HoldoutResult` on the page (D-013). Made-up data wears `NotReal`.
- Any list of signals that differed in failed parts shows `linksLasted` beside it (D-015).
- Use the shared parts: `TextField` and `TextArea` for text, `Button` with `needs` and `busy`, `Remove` or `Ask` before deleting, `Problem` for errors, `tell` for done, `ScrollBox` for wide content, `BackLink` in `PageHeader`.
- The `height` of a `Result` is the measured height of its content, `[wide, narrow]`. Measure again when the content changes.
- Signal names are column positions. Never suggest a meaning, or that neighbours are related.
- `src/api/client` is generated. Change the API, run `uv run python -m mqi.api openapi`, then `pnpm api`.
- Filters and selection live in the address.
- TanStack Table is version 9. Check its types, because most examples are for version 8.
- Anything drawn by script takes its colours from `readTokens` and redraws on `useAppearance`.
- Passing tests do not show that a page looks right. Look at the screenshots in both themes.
- Accessibility scans run in Chromium only. Behaviour is tested in all three engines.
