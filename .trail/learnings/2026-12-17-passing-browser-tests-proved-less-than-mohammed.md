---
title: Passing browser tests proved less than they seemed to
author: Mohammed
date: 2026-12-17
branch: batch/17-portfolio
cost: { minutes: 186, tokens: 847692 }
id: l-a02923fa
scope: repo
status: active
src: agent
touches:
  - README.md
  - docs/ARCHITECTURE.md
  - docs/DECISIONS.md
  - docs/PROGRESS.md
  - docs/RUNBOOK.md
  - docs/TECHNOLOGY.md
  - docs/TESTING.md
  - ".github/workflows/ci.yml"
  - ".github/workflows/release.yml"
  - frontend/e2e/product.spec.ts
---

## Decided
Look at screenshots of every screen with the real data, in both themes, before calling it done. Browser tests answer every API request themselves, and a separate suite uses the finished product with real data.

## Tried and ruled out
Relying on green tests. Fifteen passed while every chart was drawn in one wrong colour, because the reduced-motion rule turns a colour change into a transition and the old colour is read back. One test also passed only because a real API was running on the same computer.

## Watch out
Scan each state of a screen for accessibility, not only the fullest one: a fault sat in the queue's results-hidden state.
In the code: frontend/src/app/theme.ts readTokens, frontend/e2e/fake-api.ts, frontend/e2e/product.spec.ts with MQI_URL.
