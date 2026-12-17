# Design direction

Status: approved by the owner on 2026-12-17 and built in `frontend/`. See it running at `/gallery`: [RUNBOOK.md](RUNBOOK.md#interface).

## Idea

The interface should feel like a precision inspection record: calm, exact and dense where density helps. Colour is reserved for distance from the usual range, so anything coloured deserves attention.

## Signature element: the signal strip

One thin vertical tick per signal, in the order they appear in the source file. The same component is:

- **A fingerprint:** on a part's page, each tick darkens with how far that part sits from the usual range of passed parts. Two parts can be compared at a glance.
- **An overview:** across all parts, ticks show which signals shifted, or which differed between passed and failed parts.
- **Navigation:** select a tick to open that signal.

Height repeats what colour says, so the strip also works without colour. When a screen is too narrow to give each signal two pixels, the strip folds into rows instead of scrolling.

Missing measurements show as gaps, so missingness is visible instead of hidden. The order is the file's order only. The interface must not suggest that neighbouring signals are physically related.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F6F7F5` | `#101615` | Page |
| `surface` | `#FFFFFF` | `#18201E` | Tables, panels |
| `ink` | `#16201D` | `#E8EDEA` | Text |
| `muted` | `#5A6662` | `#9AA8A3` | Secondary text |
| `line` | `#D9DEDA` | `#2C3633` | Rules |
| `control` | `#7C8884` | `#6F7D78` | Edges of inputs and buttons |
| `accent` | `#0B5D66` | `#5CC1C9` | Links, focus, selection |

Text and accent contrast on `bg` and `surface` is at least 5.5:1 in light and 6.7:1 in dark. WCAG AA requires 4.5:1. Control edges reach 3.4:1, where 3:1 is required.

Shift ramp, from usual to far from usual:

| Theme | Usual | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| Light | `#B3BCB8` | `#E5B567` | `#C9792B` | `#96401A` | `#5E1F12` |
| Dark | `#46524E` | `#7A5426` | `#B56A27` | `#E39A4B` | `#FFDCA8` |

- In both themes, further from usual means stronger contrast with the page. Dark has its own steps, not inverted ones.
- In light, "usual" and step 1 are equally bright and both faint. Height and the value in words tell them apart, so the ramp is never used without them.
- Risk scores have no colour. A plain rate is drawn in ink, with its interval in grey.

## Labels that must not be missed

- **A dashed edge means "not real data":** Synthetic or Simulated. It survives printing and screenshots.
- **Experimental** has a solid edge. It marks everything that rests on the risk model.
- **The holdout result** is a block on the page: the figure, its interval, and where chance lies. It cannot be dismissed.

## Typography

- IBM Plex Sans for the interface, IBM Plex Mono for identifiers such as `S060`. Both are open source and self-hosted.
- Sizes: 12, 13, 14, 16, 20, 28. Tables use 13 with tabular figures.
- Spacing on a 4 px grid. Table rows are 36 px, or 28 px in compact mode.

## Structure

- A slim left rail in two groups, *Monitoring* and *Experimental* (D-013), then a page title with its filters, then content. No card grid: panels are separated by rules and space.
- Each screen opens with the answer, then the evidence, then the detail.
- Filters live in the URL, so any view can be shared or reloaded.

| Screen | First thing shown |
|---|---|
| Overview | Failure rate trend, and the signals that shifted most |
| Signal explorer | Signal strip, then the selected signal for passed and failed parts over time |
| Inspection queue | The holdout result, then ranked parts with a capacity slider |
| Part detail | Fingerprint, then the score beside the holdout result, and its contributions |
| Model | The holdout result, then calibration and drift |
| Policy simulator | Assumptions beside the result, marked "Simulated" |

## Interaction

- Full keyboard use: `Ctrl+K` search, `J` and `K` through the queue, `Enter` to open, `Esc` to return.
- Tooltips define terms such as "calibrated risk" in one sentence.
- Loading keeps the layout still. Empty states say why and offer the next step. Errors say what to do.
- Motion lasts 120 to 200 ms, only to show change, and respects `prefers-reduced-motion`.
- An About panel credits SECOM and states that it is semiconductor data.

## Systems studied as references

[Carbon](https://carbondesignsystem.com/) for data tables, [Radix](https://www.radix-ui.com/primitives) for accessible behaviour, and [Primer](https://primer.style/) for dense productive layouts. We borrow principles, not their look.

## Avoid

Gradients, glass effects, decorative icons, gauge charts, 3D charts, red and green as the only signal, and any control that does nothing.
