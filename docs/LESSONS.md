# Lessons

What building this project taught, where the code alone does not say it: what was decided, what was tried and ruled out, and what to watch for. Newest last.

## Roadmap format is tied to check_roadmap

*2026-12-16*

check_roadmap in scripts/check_repo.py finds batches by the exact heading form "## Batch N" and needs every label in BATCH_FIELDS written as "**Label:**". Rename a field or restyle the headings in docs/IMPLEMENTATION_ROADMAP.md and the check fails, because the labels are matched as literal text; change BATCH_FIELDS in the same commit.

## Passing browser tests proved less than they seemed to

*2026-12-17*

### Decided
Look at screenshots of every screen with the real data, in both themes, before calling it done. Browser tests answer every API request themselves, and a separate suite uses the finished product with real data.

### Tried and ruled out
Relying on green tests. Fifteen passed while every chart was drawn in one wrong colour, because the reduced-motion rule turns a colour change into a transition and the old colour is read back. One test also passed only because a real API was running on the same computer.

### Watch out
Scan each state of a screen for accessibility, not only the fullest one: a fault sat in the queue's results-hidden state.
In the code: frontend/src/app/theme.ts readTokens, frontend/e2e/fake-api.ts, frontend/e2e/product.spec.ts with MQI_URL.

## A visually hidden label inside a scrolling table can widen the whole page

*2026-12-18*

### Watch out
A screen-reader-only label (the `sr-only` class is absolutely positioned) inside a table cell escapes its `overflow-x-auto` scroll box when no ancestor inside that box is positioned. Its containing block becomes something outside the box, so it adds to the document's width and the phone "fits" check fails by a pixel or two, even though every visible element fits.

### Decided
Give the scrolling region itself `relative`, so hidden labels stay inside it.

### Tried and ruled out
Looking for wide elements with getBoundingClientRect found nothing outside the region, which is what pointed at an absolutely positioned descendant.

In the code: frontend/src/features/simulator/Explore.tsx, the "Map of costs" region.

## A button test that fails now and then was the page moving under the pointer

*2026-12-19*

### Decided
Treat a browser test that now and then cannot find the result of a click as a fault in the page first. Here the block above the button was still loading, so the button moved between press and release and the click was lost. People lose clicks the same way. Placeholders now have the measured height of what replaces them.

### Tried and ruled out
Re-running the failed check. It would have passed, and left the fault in place. Guessing placeholder heights, as before, was wrong by up to 2,000 pixels on a phone.

### Watch out
The usual layout-shift score of the browser read almost zero, because it only counts what is on screen and the API on this computer answers at once. Hold every answer back by a different delay and track how far headings and buttons move.
A dialog opened without a trigger element does not give the focus back, and Safari does not focus a clicked button at all. Both need doing by hand.

In the code: `height={[wide, narrow]}` on `Result`, `opener` in `Confirm.tsx`, the held-back answer in `e2e/interaction.spec.ts`.

## The online demo compares every build with the real API, because an older scikit-learn gives wrong risks without complaint

*2026-12-20*

### Decided
Run the product's own Python in the visitor's browser and compare its answers with the real API at every build. The build stops at any difference.

### Tried and ruled out
- Loading the published model with the browser's older scikit-learn. It loads with only a version warning and gives risks near 49% where the real ones are near 4%: newer versions calibrate the log-odds of a score, older ones the score itself.
- Letting the browser check the checksum of each package. Safari's engine fails that check on files it has kept. The checksums come from the same address as the files, so the real check is the one at build time.
- Loading library modules only when used. It moves the wait and does not shorten it. Compiling the packages once at build time does.

### Watch out
- A new version of Pyodide or of the product's libraries can change numbers. The comparison is what notices.
- Every answer a usual view needs should have a recorded file, or that view waits half a minute for Python.

In the code: frontend/demo/check.mjs, src/mqi/demo/browser.py, src/mqi/demo/wheels.py.
