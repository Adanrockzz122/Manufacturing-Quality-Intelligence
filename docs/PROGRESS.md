# Progress

**Current state:** Batch 1 complete. The repository is public, and CI passes on Windows and Linux.
**Next batch:** Batch 2, Data acquisition. Not yet approved.

## Waiting on the owner

1. Approve Batch 2, including the 1.9 MB SECOM download.

---

## Batch 0: Environment and repository setup (2026-12-17)

**Implemented:** environment audit, local repository, documentation, Trail wiring, hygiene check, CI workflow, roadmap. No application code.

### Environment

| Item | Found | Verdict |
|---|---|---|
| Windows 11 Home, i5-12450HX, 12 threads | Build 26300 | Good |
| Memory | 15.7 GB, 5.4 GB free | Ample for SECOM |
| GPU | RTX 3050, 6 GB | Not needed |
| Disk | 93 GB free | Enough |
| Git | 2.53.0 | Ready |
| GitHub CLI | 2.105.0, signed in | Ready. Token lacks the `workflow` scope |
| Python | 3.11.0 | Left alone; the project gets its own 3.14 |
| Node.js, npm | 24.14.1, 11.11.0 | Left alone; the project gets its own Node.js 26 LTS |
| Docker, Compose | 29.9.3, 5.7.0 | Installed, not running. Needed from Batch 10 |
| VS Code | 1.150.0, with Python, Containers and Claude Code extensions | Ready |
| Claude Code | 2.1.322 | Ready |
| uv | Missing | Batch 1 |

**Files changed:** everything in the repository is new.

### Tests performed

| Test | Result |
|---|---|
| Hygiene check on the repository | Pass, 0 problems |
| Hygiene check against 7 planted problems | All 7 caught |
| Ignore rules for data, secrets, models, local settings | Pass |
| Installed Trail matches the published npm package | Identical |
| Trail leaves user-level Claude settings unchanged | Pass, compared before and after |
| Trail query, callers, status and 5 hooks on Windows | Pass |
| Trail save and recall of a lesson | Pass, once the files were tracked by Git |
| CI on GitHub | **Not run** |

**Commits:** see `git log`. A commit cannot contain its own hash, so each batch's hashes are recorded by the next one.

**Known limitations**

- CI has not run, because nothing has been pushed.
- Docker Desktop was not started, so containers are untested.
- Dataset figures come from public sources, not from the data.

### Revision: switch to SECOM (2026-12-17)

**Changed:** data dictionary, specification, architecture, design, testing, roadmap batches 2 to 16, decisions D-003, D-008 and D-009, and agent rules. The hygiene check now also blocks `.data` files.

**Environment:** the project moved to a permanent folder with a short path. Git history was restored, the long-path setting was removed, and Trail was set up again. Its hooks were then seen running by themselves.

**Batch 0 commits:** `19f45cc`, `5018591`, `9f4fc2e`.

**Not done:** SECOM has not been downloaded.

### Revision: technology standard and evaluation protocol (2026-12-17)

**Changed:** added TECHNOLOGY.md and the standing rules in `CLAUDE.md`; moved from Python 3.12 to 3.14, PostgreSQL 17 to 18, npm to pnpm, and TypeScript to a tested 6.0.3; made repeated stratified validation the basis for comparing models; fixed the go or no-go criteria in advance; recorded the GitHub decisions.

**Tested in a temporary folder:** dependency resolution on four Python versions and two platforms, and API client generation on TypeScript 6 (pass) and 7 (fail).

**Git:** this repository now commits with the GitHub no-reply address. The first four commits still carry the personal address. A trial rewrite on a copy kept every file, date, author name and message the same.

**Previous revision's commit:** `516422e`.

**Not done:** Batch 1 has not started. Nothing is installed, downloaded or pushed.

---

## Batch 1: Toolchain and quality gates (2026-12-17)

**Implemented**

- uv 0.13.16 and Python 3.14.11 for this user. The system Python 3.11.0 is unchanged.
- Locked environment, settings module, one check command, pre-commit hooks, VS Code setup, CI on Windows and Linux, MIT licence.
- Enforced module boundaries, and a block on `pip install` for Claude Code.

**Repository changes before the batch**

- Backed up everything to a bundle outside the project, and proved it restores.
- Rewrote four commit emails to the GitHub no-reply address. Files, dates, names and messages are identical. Commit IDs in this file were updated to match.
- Merged `docs/switch-to-secom` into `main` and kept the branch. `a4cab18` is the technology standard commit, `6fa3660` the merge.

**Files changed:** `pyproject.toml`, `uv.lock`, `.python-version`, `LICENSE`, `.env.example`, `.pre-commit-config.yaml`, `.vscode/`, `.claude/settings.json`, `.github/workflows/ci.yml`, `src/mqi/`, `tests/`, `scripts/`, and documentation.

### Tests performed

| Test | Result |
|---|---|
| Full check: hygiene, lint, format, types, boundaries, 36 tests | Pass |
| Same check in a fresh clone | Pass |
| Planted lint, type, test and boundary errors | All caught |
| Outdated lockfile | Rejected |
| Project interpreter used from a normal terminal | Pass |
| Trail hook kept in `.claude/settings.json` | Pass |
| CI on GitHub, Windows and Linux ([pull request 1](https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence/pull/1)) | Pass, 36 tests on each |
| Fresh clone of the public repository | Pass |
| Publication audit of every commit: secrets, data, binaries, emails | Pass |
| VS Code showing the project interpreter | **Not checked by eye**; the setting and file are in place |

**Commits:** `300a314`, `ec64a8f`, `9334f29`, `df4625b`, `95a8703`, and the publication update after them.

**Known limitations**

- The Ruff extension is not installed in VS Code. It is recommended when the folder opens. Until then, formatting happens on commit.
- The libraries for later batches, such as FastAPI, are installed and import correctly, but are otherwise untested.
