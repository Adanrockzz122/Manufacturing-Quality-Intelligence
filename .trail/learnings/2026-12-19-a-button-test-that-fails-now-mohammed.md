---
title: A button test that fails now and then was the page moving under the pointer
author: Mohammed
date: 2026-12-19
branch: batch/26-interface-polish
cost: { minutes: 1, tokens: 6301 }
id: l-b016deb9
scope: repo
status: active
src: agent
touches:
  - frontend/src/ui/Result.tsx
  - frontend/src/ui/states.tsx
  - frontend/src/ui/Confirm.tsx
  - frontend/src/features/simulator/Simulator.tsx
---

## Decided
Treat a browser test that now and then cannot find the result of a click as a fault in the page first. Here the block above the button was still loading, so the button moved between press and release and the click was lost. People lose clicks the same way. Placeholders now have the measured height of what replaces them.

## Tried and ruled out
Re-running the failed check. It would have passed, and left the fault in place. Guessing placeholder heights, as before, was wrong by up to 2,000 pixels on a phone.

## Watch out
The usual layout-shift score of the browser read almost zero, because it only counts what is on screen and the API on this computer answers at once. Hold every answer back by a different delay and track how far headings and buttons move.
A dialog opened without a trigger element does not give the focus back, and Safari does not focus a clicked button at all. Both need doing by hand.

In the code: `height={[wide, narrow]}` on `Result`, `opener` in `Confirm.tsx`, the held-back answer in `e2e/interaction.spec.ts`.
