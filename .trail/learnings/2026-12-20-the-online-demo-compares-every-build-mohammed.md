---
title: "The online demo compares every build with the real API, because an older scikit-learn gives wrong risks without complaint"
author: Mohammed
date: 2026-12-20
branch: batch/28-online-demo
cost: { minutes: 97, tokens: 404118 }
id: l-e631505f
scope: repo
status: active
src: agent
touches:
  - CLAUDE.md
  - README.md
  - docs/ARCHITECTURE.md
  - docs/CASE_STUDY.md
  - docs/DECISIONS.md
  - docs/DEMO.md
  - docs/HOSTING.md
  - docs/IMPLEMENTATION_ROADMAP.md
  - docs/PROGRESS.md
  - docs/TECHNOLOGY.md
---

## Decided
Run the product's own Python in the visitor's browser and compare its answers with the real API at every build. The build stops at any difference.

## Tried and ruled out
- Loading the published model with the browser's older scikit-learn. It loads with only a version warning and gives risks near 49% where the real ones are near 4%: newer versions calibrate the log-odds of a score, older ones the score itself.
- Letting the browser check the checksum of each package. Safari's engine fails that check on files it has kept. The checksums come from the same address as the files, so the real check is the one at build time.
- Loading library modules only when used. It moves the wait and does not shorten it. Compiling the packages once at build time does.

## Watch out
- A new version of Pyodide or of the product's libraries can change numbers. The comparison is what notices.
- Every answer a usual view needs should have a recorded file, or that view waits half a minute for Python.

In the code: frontend/demo/check.mjs, src/mqi/demo/browser.py, src/mqi/demo/wheels.py.
