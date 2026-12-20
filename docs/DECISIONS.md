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
| D-011 | GitHub: public, `Manufacturing-Quality-Intelligence`, no-reply commit email | Accepted (owner); published 2026-12-17 |
| D-012 | Adjust the evaluation for the falling failure rate | Accepted (owner, 2026-12-17) |
| D-013 | How to position the product after the holdout result | Accepted (owner, 2026-12-17): option A, process monitoring |
| D-014 | Run on one computer only, with no public demo | Accepted (owner, 2026-12-17). The public demo is now D-017 |
| D-015 | Differences in failed parts are shown as history, not as links | Accepted; follows from a check fixed beforehand |
| D-016 | Build all 75 proposed features after 1.0.0 | Accepted (owner, 2026-12-18) |
| D-017 | A public demo that runs in the visitor's browser | Accepted: the owner asked for one without cost (2026-12-20) |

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

Already installed (0.30.5, current) and used in two other projects. It is wired with `--no-global`, so nothing in `~/.claude` changes and other projects are unaffected. Measurements and limits are in [WORKFLOW.md](WORKFLOW.md#trail-code).

**Review after Batch 3: keep it.** In three plain-language questions about the data code, Trail listed the right function among its top three results each time, for about 280 tokens per answer. Reading the data modules in full would cost about 3,900. With the session-start cost of about 1,560 tokens, it pays for itself after one or two lookups that avoid a full read. Its searches still do not cover documents.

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

The repository is public. SECOM's CC BY 4.0 licence allows this with credit, which the README gives, and no data files are committed. Our own code is under the MIT licence, which does not cover SECOM.

Commits use the account's GitHub no-reply address. It was confirmed from commits that GitHub itself signed for the account, not worked out from the username.

## D-012: Evaluation and the falling failure rate

Batch 2 found that 61 of the 104 failures fall in the first third of the parts. This affects the plan in two ways.

**Shuffled validation can reward the calendar.** Being early is itself predictive (AUC 0.64), so a model could score well by recognising when a part was made. Changes:

1. Add a time-only baseline, and require any model to beat it.
2. Report results within time periods as well as overall.
3. Give the expanding-window results more weight if the two methods disagree.
4. Use two expanding windows, training first on the earliest 40% of development parts. With a 25% holdout, each window then contains 11 failures. Three windows would leave one with 4, and five would leave one with 2.
5. In the permutation test, shuffle results within time periods, so that chance includes the effect of time.

**The planned holdout is smaller than assumed.**

| Holdout | Parts | Failures in it | Failures left for development | 95% interval around an AUC of 0.70 |
|---|---|---|---|---|
| Latest 20% | 314 | 17 | 87 | about ±0.14 |
| **Latest 25% (chosen)** | 392 | 24 | 80 | about ±0.12 |
| Latest 30% | 471 | 26 | 78 | about ±0.12 |

The 25% split starts on 29 September 2008. It gains seven failures over 20%, while going to 30% adds only two. 

**Batch 4 supports these changes.** Of 19 signals that look related to failure when time is ignored, only 6 still do when parts are compared within the same period. Shuffled validation alone would reward the other 13. See [EDA_FINDINGS.md](EDA_FINDINGS.md).

**The first real run showed why this matters.** The logistic regression reached a ROC-AUC of 0.685, but was no better than the time-only baseline. See [MODEL_CARD.md](MODEL_CARD.md).

## D-013: Positioning after the holdout result

**The calculated result.** LightGBM meets every go criterion fixed in [TESTING.md](TESTING.md#decision-points), two of them by less than 0.01, so by the letter of the rule this is a *go*. The holdout reads as inconclusive, which does not overturn it.

**Why that is not the whole story.** D-012 says time-ordered evidence carries more weight when the methods disagree. They do disagree: skill is visible in shuffled validation and absent on the holdout. A product that promises to predict failures would be promising something the evidence does not support.

| Option | What the product leads with | For | Against |
|---|---|---|---|
| **A (chosen)** | Monitoring: which signals shifted, when, and how failure rates moved. Risk scores are kept, marked experimental, beside their real holdout result | Every claim is supported. Drift is strong and well measured here. Shows mature judgement | Less striking than "predicts failures" |
| B | Failure prediction, as first planned | Matches the original brief | Leads with the part that did not hold up |
| C | Stop at the analysis, with no interface | Least work | Loses the product side of the portfolio |

The data, explanation, storage and API work in Batches 8 to 11 is needed for both A and B, so it continues. The interface in Batch 12 is where the options part ways.

**Decision: A.** What follows from it:

1. The product describes itself as process monitoring everywhere: README, specification and interface.
2. Navigation has two groups. Overview and Signals come first, under *Monitoring*. The inspection queue, model and simulator follow, under *Experimental*.
3. Every screen showing a risk score also shows the holdout result. This is part of the page, not a tooltip.
4. Colour marks how far something sits from its usual range. Risk scores get no colour of their own, because a warm colour would suggest a confidence the evidence does not support.
5. No analysis, criterion or published result changes.

## D-014: Local only

The product is delivered as something anyone can run on their own computer, not as a hosted site. A public site would cost money, and would need a login or the removal of saved scenarios, because anyone could delete them.

| Choice | Why | Not chosen |
|---|---|---|
| One image serves the API and the interface | One address, one thing to build, scan and start | A separate web server in front: useful with many users, or for encryption |
| A setup container prepares everything on the first start | Docker is the only requirement. The app itself can then run without permission to write | Shipping the data or the model: the repository commits neither |
| The password is made inside Docker | Nothing to copy or leak, and no setup step | A `.env` file, which needs a tool to create it |
| Only `localhost` is answered | Without a login, a web page elsewhere could otherwise reach the app through the visitor's browser | |

To publish a demo later, decide who may write, add limits for each visitor, and serve it over HTTPS under an allowed name.

## D-015: Differences that did not last

The product used to present 14 signals as "linked to failure". A check planned and committed before it was run asked whether the signals found in the earliest parts still differed in the parts made after them. They did not: an average AUC of 0.506 (0.440 to 0.576).

1. The screens say "differed in failed parts", and always add that this did not last.
2. The signals stay visible. Hiding them would hide the failed check as well.
3. D-013 stands. It rests on the shifts, which passed a harder test of their own in the same audit.

The evaluation of the model, its criteria and its results are unchanged.

## D-016: All 75 features

The owner asked for every feature in the [proposal](FEATURE_DISCOVERY_AND_PRODUCT_EVOLUTION.md), with sensible technical choices made along the way. That covers the items the proposal marked as needing approval, within these limits, which the owner set at the same time:

1. The established evaluation, its criteria and its published results do not change. New model analyses are additions, use development parts only, and never read holdout outcomes.
2. No costs, no public site and no new release. The assistant (X06) therefore uses no hosted language model, and sign-in (L17) stays off unless someone turns it on.
3. A feature that needs data SECOM lacks is built as a foundation and shown on synthetic data, labelled as such. [FEATURE_STATUS.md](FEATURE_STATUS.md) records what is missing.
4. Part pages now compare with what was known before a part's period. The old comparison with the whole record is one click away.

## D-017: A public demo without a server

The owner asked on 2026-12-20 for a public address that works without their laptop, at no cost, and without exposing secrets or data. [HOSTING.md](HOSTING.md) compares the options.

1. The demo is plain files on GitHub Pages: recorded answers, and the product's own Python running in the visitor's browser.
2. That settles what D-014 asked for before any public site. Nobody can write to anything shared, and there is no server to protect. D-014 still holds for the product itself, which answers only on its own computer.
3. The browser has older versions of some libraries than the product. D-010 stands for the product. The demo may use them only because every build compares its answers with the real ones.
4. It is published from `main` by a workflow. It is not a release.

**Not chosen:** a free server, because those found either sleep, lack the memory, or need a paid plan or a card; and recorded pages alone, because the parts worth trying are the ones that calculate.
