# Progress

**Current state:** Batch 0 complete locally, awaiting the owner's review.
**Next batch:** Batch 1, Toolchain and quality gates. Not yet approved.

## Waiting on the owner

1. Approve the stack, design direction and roadmap.
2. Decide how to use the Bosch data (D-003).
3. GitHub: repository name, visibility, and which email commits should show.
4. Approve installing uv and Python 3.12 for this user.
5. Choose a permanent folder with a short path.

---

## Batch 0: Environment and repository setup (2026-12-17)

**Implemented:** environment audit, local repository, documentation, Trail wiring, hygiene check, CI workflow, roadmap. No application code.

### Environment

| Item | Found | Verdict |
|---|---|---|
| Windows 11 Home, i5-12450HX, 12 threads | Build 26300 | Good |
| Memory | 15.7 GB, 5.4 GB free | Tight for this dataset; see ARCHITECTURE.md |
| GPU | RTX 3050, 6 GB | Optional, for XGBoost |
| Disk | 93 GB free | Enough |
| Git | 2.53.0 | Ready |
| GitHub CLI | 2.105.0, signed in | Ready. Token lacks the `workflow` scope |
| Python | 3.11.0 | **Too old**; 3.12 needed |
| Node.js, npm | 24.14.1, 11.11.0 | Ready |
| Docker, Compose | 29.9.3, 5.7.0 | Installed, not running. Needed from Batch 10 |
| VS Code | 1.150.0, with Python, Containers and Claude Code extensions | Ready |
| Claude Code | 2.1.322 | Ready |
| uv, Kaggle CLI | Missing | Batch 1 and Batch 2 |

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

- The repository currently sits in a very long folder path (215 characters). Git commits failed until `core.longpaths` was set for this repository. Windows allows long paths on this machine, but some Node.js and Python build tools do not. Use a short path before Batch 1 installs anything.
- CI has not run, because nothing has been pushed.
- Docker Desktop was not started, so containers are untested.
- Trail's hooks were run by hand. They load by themselves only in a new Claude Code session opened in this folder.
- Dataset figures come from public sources, not from the data.
