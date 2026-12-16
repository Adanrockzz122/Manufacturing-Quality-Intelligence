---
title: Roadmap format is tied to check_roadmap
author: Mohammed
date: 2026-12-16
branch: main
cost: { minutes: 1, tokens: 2902 }
id: l-65366cb1
scope: repo
status: active
src: agent
touches:
  - "scripts/check_repo.py#check_roadmap"
---

check_roadmap in scripts/check_repo.py finds batches by the exact heading form "## Batch N" and needs every label in BATCH_FIELDS written as "**Label:**". Rename a field or restyle the headings in docs/IMPLEMENTATION_ROADMAP.md and the check fails, because the labels are matched as literal text; change BATCH_FIELDS in the same commit.
