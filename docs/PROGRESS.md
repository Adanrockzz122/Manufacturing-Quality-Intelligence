# Progress

**Current state:** Batch 0 complete locally. The dataset is now SECOM (D-003), and the plan has been revised to match.
**Next batch:** Batch 1, Toolchain and quality gates. Not yet approved.

## Waiting on the owner

1. Approve the revised stack, design direction and roadmap.
2. GitHub: repository name, visibility, and which email commits should show.
3. Approve installing uv and Python 3.12 for this user.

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
| Python | 3.11.0 | **Too old**; 3.12 needed |
| Node.js, npm | 24.14.1, 11.11.0 | Ready |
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

**Batch 0 commits:** `5b64614`, `0febf3f`, `811052e`.

**Not done:** SECOM has not been downloaded.
