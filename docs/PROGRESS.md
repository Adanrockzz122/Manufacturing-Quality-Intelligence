# Progress

**Current state:** Batch 0 complete locally. The dataset is now SECOM (D-003), and the plan has been revised to match.
**Next batch:** Batch 1, Toolchain and quality gates. Not yet approved.

## Waiting on the owner

1. Approve Batch 1. This includes installing uv and its own Python 3.14 for this user.
2. Approve rewriting the email on the first four commits.
3. Later, approve creating the public GitHub repository and the first push.
4. Choose a licence for the code. MIT is recommended.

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

**Batch 0 commits:** `5b64614`, `0febf3f`, `811052e`.

**Not done:** SECOM has not been downloaded.

### Revision: technology standard and evaluation protocol (2026-12-17)

**Changed:** added TECHNOLOGY.md and the standing rules in `CLAUDE.md`; moved from Python 3.12 to 3.14, PostgreSQL 17 to 18, npm to pnpm, and TypeScript to a tested 6.0.3; made repeated stratified validation the basis for comparing models; fixed the go or no-go criteria in advance; recorded the GitHub decisions.

**Tested in a temporary folder:** dependency resolution on four Python versions and two platforms, and API client generation on TypeScript 6 (pass) and 7 (fail).

**Git:** this repository now commits with the GitHub no-reply address. The first four commits still carry the personal address. A trial rewrite on a copy kept every file, date, author name and message the same.

**Previous revision's commit:** `0a36658`.

**Not done:** Batch 1 has not started. Nothing is installed, downloaded or pushed.
