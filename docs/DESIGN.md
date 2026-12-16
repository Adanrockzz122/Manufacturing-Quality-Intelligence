# Design direction

Status: proposal. No interface has been built. Contrast ratios below were calculated; everything else is tested in Batch 12.

## Idea

The interface should feel like a precision inspection record: calm, exact and dense where density helps. Colour is reserved for risk, so anything coloured deserves attention.

## Signature element: the line strip

Four horizontal tracks, L0 to L3, with a tick for each station. The same component is:

- **Navigation:** select a station to filter the page.
- **A heat strip:** failure rate or volume per station.
- **A route:** on a part's page, the stations that part visited.

It comes straight from the data's own structure, so it stays meaningful without inventing station names.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F6F7F5` | `#101615` | Page |
| `surface` | `#FFFFFF` | `#18201E` | Tables, panels |
| `ink` | `#16201D` | `#E8EDEA` | Text |
| `muted` | `#5A6662` | `#9AA8A3` | Secondary text |
| `line` | `#D9DEDA` | `#2C3633` | Rules |
| `accent` | `#0B5D66` | `#5CC1C9` | Links, focus, selection |

Text and accent contrast on `bg` and `surface` is at least 5.5:1 in light and 6.7:1 in dark. WCAG AA requires 4.5:1.

Risk ramp, low to high: `#F3E3C3` `#E5B567` `#C9792B` `#96401A` `#5E1F12`. Lightness falls steadily, so it survives greyscale and colour blindness. The two lightest steps are too faint on white to stand alone, so risk always appears with its number.

## Typography

- IBM Plex Sans for the interface, IBM Plex Mono for identifiers such as `L3_S36_F3939`. Both are open source and self-hosted.
- Sizes: 12, 13, 14, 16, 20, 28. Tables use 13 with tabular figures.
- Spacing on a 4 px grid. Table rows are 36 px, or 28 px in compact mode.

## Structure

- A slim left rail, a page title with its filters, then content. No card grid: panels are separated by rules and space.
- Each screen opens with the answer, then the evidence, then the detail.
- Filters live in the URL, so any view can be shared or reloaded.

| Screen | First thing shown |
|---|---|
| Overview | Failure rate trend, and the stations furthest from the norm |
| Line explorer | Line strip, then the selected station's history |
| Inspection queue | Ranked parts, with a capacity slider showing expected catches |
| Part detail | Risk, route and top contributions |
| Model | Precision-recall curve, calibration, drift |
| Policy simulator | Assumptions beside the result, marked "Simulated" |

## Interaction

- Full keyboard use: `Ctrl+K` search, `J` and `K` through the queue, `Enter` to open, `Esc` to return.
- Tooltips define terms such as "calibrated risk" in one sentence.
- Loading keeps the layout still. Empty states say why and offer the next step. Errors say what to do.
- Motion lasts 120 to 200 ms, only to show change, and respects `prefers-reduced-motion`.
- A persistent label shows whether the data is Bosch (local) or Synthetic.

## Systems studied as references

[Carbon](https://carbondesignsystem.com/) for data tables, [Radix](https://www.radix-ui.com/primitives) for accessible behaviour, and [Primer](https://primer.style/) for dense productive layouts. We borrow principles, not their look.

## Avoid

Gradients, glass effects, decorative icons, gauge charts, 3D charts, red and green as the only signal, and any control that does nothing.
