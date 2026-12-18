---
title: A visually hidden label inside a scrolling table can widen the whole page
author: Mohammed
date: 2026-12-18
branch: batch/25-virtual-factory
cost: { minutes: 358, tokens: 2324946 }
id: l-f60dbf10
scope: repo
status: active
src: agent
touches:
  - docs/openapi.json
  - "frontend/src/api/client/@tanstack/react-query.gen.ts"
  - frontend/src/api/client/index.ts
  - frontend/src/api/client/sdk.gen.ts
  - frontend/src/api/client/types.gen.ts
  - migrations/versions/0007_keep_factory_runs_and_sealed_forecasts.py
  - pyproject.toml
  - src/mqi/analytics/landscape.py
  - src/mqi/api/app.py
  - src/mqi/api/assistant.py
---

## Watch out
A screen-reader-only label (the `sr-only` class is absolutely positioned) inside a table cell escapes its `overflow-x-auto` scroll box when no ancestor inside that box is positioned. Its containing block becomes something outside the box, so it adds to the document's width and the phone "fits" check fails by a pixel or two, even though every visible element fits.

## Decided
Give the scrolling region itself `relative`, so hidden labels stay inside it.

## Tried and ruled out
Looking for wide elements with getBoundingClientRect found nothing outside the region, which is what pointed at an absolutely positioned descendant.

In the code: frontend/src/features/simulator/Explore.tsx, the "Map of costs" region.
