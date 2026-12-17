/** Geometry of the signal strip, kept apart from drawing so that it can be tested. */

export const ROW_HEIGHT = 56;
export const ROW_GAP = 20;
const MIN_PITCH = 2;

export interface StripLayout {
  rows: number;
  perRow: number;
  pitch: number;
  height: number;
}

/** One row if each signal gets two pixels, otherwise as many rows as that needs. */
export function layoutStrip(count: number, width: number): StripLayout {
  const fits = Math.max(1, Math.floor(width / MIN_PITCH));
  const rows = Math.max(1, Math.ceil(count / fits));
  const perRow = Math.max(1, Math.ceil(count / rows));
  return { rows, perRow, pitch: width / perRow, height: rows * (ROW_HEIGHT + ROW_GAP) };
}

export function positionOf(index: number, layout: StripLayout) {
  return {
    x: (index % layout.perRow) * layout.pitch,
    y: Math.floor(index / layout.perRow) * (ROW_HEIGHT + ROW_GAP),
  };
}

export function indexAt(x: number, y: number, count: number, layout: StripLayout): number {
  const row = clamp(Math.floor(y / (ROW_HEIGHT + ROW_GAP)), 0, layout.rows - 1);
  const column = clamp(Math.floor(x / layout.pitch), 0, layout.perRow - 1);
  return clamp(row * layout.perRow + column, 0, count - 1);
}

export type Level = 0 | 1 | 2 | 3 | 4;
export type Steps = readonly [number, number, number, number];

export function levelOf(value: number, steps: Steps): Level {
  const size = Math.abs(value);
  return steps.filter((step) => size >= step).length as Level;
}

/** Share of the row a tick fills. Height repeats what colour says, and never reaches zero,
 * so a usual signal cannot be mistaken for a missing one. */
export function tickHeight(value: number, steps: Steps): number {
  const ceiling = steps[3] * 1.25;
  return 0.14 + 0.86 * Math.sqrt(Math.min(Math.abs(value), ceiling) / ceiling);
}

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

/** Where a key moves the selection, or undefined if the key means nothing here. */
export function moveBy(key: string, index: number, count: number, layout: StripLayout) {
  const folded = layout.rows > 1;
  const within = (next: number) => clamp(next, 0, count - 1);
  // Between rows, a move past the edge stays put instead of jumping to the far end.
  const vertical = (next: number) => (next < 0 || next >= count ? index : next);
  switch (key) {
    case "ArrowRight":
      return within(index + 1);
    case "ArrowLeft":
      return within(index - 1);
    case "ArrowUp":
      return folded ? vertical(index - layout.perRow) : within(index + 1);
    case "ArrowDown":
      return folded ? vertical(index + layout.perRow) : within(index - 1);
    case "PageUp":
      return within(index + 25);
    case "PageDown":
      return within(index - 25);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return undefined;
  }
}
