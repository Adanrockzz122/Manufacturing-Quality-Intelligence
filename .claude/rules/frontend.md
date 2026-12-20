---
paths:
  - "frontend/**"
---

# Interface rules

- Follow `docs/DESIGN.md`. Use the tokens in `src/styles.css`, never a raw colour.
- Colour means distance from usual. Never colour a risk score, and never let colour carry meaning alone.
- Any screen with a risk score shows `HoldoutResult` on the page (D-013). Made-up data wears `NotReal`.
- Any list of signals that differed in failed parts shows `linksLasted` beside it (D-015).
- Use the shared parts: `TextField` and `TextArea` for text, `Button` with `needs` and `busy`, `Remove` or `Ask` before deleting, `Problem` for errors, `tell` for done, `ScrollBox` for wide content, `BackLink` in `PageHeader`.
- The `height` of a `Result` is the measured height of its content, `[wide, narrow]`. Measure again when the content changes.
- Signal names are column positions. Never suggest a meaning, or that neighbours are related.
- `src/api/client` is generated. Change the API, run `uv run python -m mqi.api openapi`, then `pnpm api`.
- Filters and selection live in the address.
- TanStack Table is version 9. Check its types, because most examples are for version 8.
- Anything drawn by script takes its colours from `readTokens` and redraws on `useAppearance`.
- Passing tests do not show that a page looks right. Look at the screenshots in both themes.
- Accessibility scans run in Chromium only. Behaviour is tested in all three engines.
