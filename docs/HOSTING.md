# Hosting the online demo

**Address:** <https://adanrockzz122.github.io/Manufacturing-Quality-Intelligence/>

The demo is plain files on GitHub Pages. There is no server, no database to reach, no account and no secret. The product's own Python code runs inside each visitor's browser.

## How it works

| A visitor | What answers |
|---|---|
| Looks around | About 5,000 answers recorded from the real API, as files. Pages open in about a second |
| Asks for something without a file, such as another control chart | The same API, run by [Pyodide](https://pyodide.org/) (Python compiled for browsers). It starts when first needed |
| Saves a note, or runs the virtual factory | The same, with SQLite in place of PostgreSQL. The result is kept in that browser only |

`src/mqi/demo/browser.py` bridges the differences: no threads, no other processes, no PostgreSQL. Every route and every calculation is the product's own code.

**Checked at every build.** `frontend/demo/check.mjs` asks the browser's Python 27 questions, among them the risk scores of six parts, and compares each number with the real API's answer. The build stops at a difference of more than one part in a billion. This is needed: the scikit-learn in Pyodide is older than the one that saved the model. It loads the file without complaint, but calibrates the score itself instead of its log-odds, and gives risks near 49% where the real ones are near 4%. `calibrate_on_log_odds` corrects that.

## What was compared

Checked on 2026-12-20 on each provider's own pages.

| Option | Whole product as it is? | Cost | Why not |
|---|---|---|---|
| **GitHub Pages, with Python in the browser** | Same code, other database | None | **Chosen** |
| [Hugging Face Spaces](https://huggingface.co/docs/hub/en/spaces-overview) with Docker | Yes, in one container. 2 processors and 16 GB | A paid plan is needed to create a Docker Space | Not free. Sleeps after 48 hours unused, and its disk is not kept |
| [Render](https://render.com/docs/free) | No. 512 MB of memory, and this API grows to about 1.1 GB | None | Sleeps after 15 minutes and takes about a minute to wake. Its free database expires after 30 days |
| [Fly.io](https://fly.io/docs/about/pricing/) | Yes | 5 dollars of use a month, once a card is added | Needs a card, and charges past the allowance |
| [Google Cloud Run](https://cloud.google.com/run/pricing) with [Neon](https://neon.com/docs/introduction/plans) | Yes, after some work | Free within monthly limits | Needs a billing account, and can charge |
| A small rented server | Yes, unchanged | Some dollars a month | Costs money, and someone has to keep it patched |

A hosted API would also have to be made safe first. The product has no limits per visitor, anyone could delete what others saved, and D-014 asks for both to be settled before a public site.

**Can the Docker setup be hosted as it is?** Only on a machine with about 2 GB of memory and a disk that is kept. `deploy/product.yaml` starts four containers, answers only to `localhost`, and has sign-in off. All three are right for one computer and wrong for the internet.

## Security

- Visitors' browsers do the work, so there is no server to attack or overload, and no visitor can see or change what another one saved.
- The page may load code only from its own address. A test fails if it contacts any other.
- Packages come from Pyodide's and uv's lockfiles. Each download is checked against its checksum, and then served from the demo's own address.
- The workflow uses no secret. The job that publishes runs none of the project's code.
- Published with the demo: the SECOM readings (public, CC BY 4.0, credited on the page) and the fitted model. Nothing from anyone's own copy of the product: the build makes its own database from the public data.

## Limits

- **Python takes about 20 to 30 seconds to start** on a laptop, and fetches about 50 MB the first time. A message says so. Recorded pages do not need it.
- Python needs about 1 GB of memory. Older phones may refuse. The recorded pages still work there.
- What a visitor saves belongs to one browser and one version of the demo. Publishing a new version starts them afresh, and the last of two open tabs wins.
- Left out: working published results out again, which takes a whole computer several minutes, and live connections.
- GitHub Pages cannot send security headers, so the page carries its own policy. It cannot stop another site from showing it in a frame. With no account and nothing to steal, that does little harm.
- GitHub allows about 100 GB of traffic a month, which is some 2,000 visitors who start Python, and far more who do not.

## Publishing

Every merge to `main` builds, checks and publishes the demo: `.github/workflows/demo.yml`. Pull requests do all of it except publishing.

On this computer, with the database loaded as in the [runbook](RUNBOOK.md#results):

```powershell
uv run python -m mqi.demo
```

```powershell
pnpm --dir frontend demo:check
```

```powershell
pnpm --dir frontend demo:build
```

```powershell
pnpm --dir frontend demo:preview
```

Then open <http://127.0.0.1:4174/Manufacturing-Quality-Intelligence/>. `pnpm --dir frontend demo:test` runs its browser tests. With `DEMO_URL` set, they test the public address instead.

**To take it down:** repository settings, Pages, Unpublish site.
