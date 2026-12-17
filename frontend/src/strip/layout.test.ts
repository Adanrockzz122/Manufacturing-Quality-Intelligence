import { describe, expect, it } from "vitest";

import {
  indexAt,
  layoutStrip,
  levelOf,
  moveBy,
  positionOf,
  tickHeight,
  type Steps,
} from "./layout";

const STEPS: Steps = [1, 2, 3, 5];

describe("layoutStrip", () => {
  it("uses one row when every signal gets two pixels", () => {
    expect(layoutStrip(590, 1180)).toMatchObject({ rows: 1, perRow: 590, pitch: 2 });
  });

  it.each([343, 700, 1168])("folds into rows that hold every signal at %i pixels", (width) => {
    const layout = layoutStrip(590, width);
    expect(layout.rows).toBeGreaterThan(1);
    expect(layout.rows * layout.perRow).toBeGreaterThanOrEqual(590);
    expect(layout.pitch).toBeGreaterThanOrEqual(2);
  });

  it.each([343, 1168, 1600])("finds each tick again from its position at %i pixels", (width) => {
    const layout = layoutStrip(590, width);
    for (let index = 0; index < 590; index++) {
      const { x, y } = positionOf(index, layout);
      expect(indexAt(x + layout.pitch / 2, y + 10, 590, layout)).toBe(index);
    }
  });

  it("keeps a pointer outside the strip within it", () => {
    const layout = layoutStrip(590, 700);
    expect(indexAt(-50, -50, 590, layout)).toBe(0);
    expect(indexAt(9999, 9999, 590, layout)).toBe(589);
  });
});

describe("steps", () => {
  it.each([
    [0, 0],
    [0.99, 0],
    [1, 1],
    [-2.5, 2],
    [5, 4],
    [80, 4],
  ])("puts a distance of %d in step %d", (value, level) => {
    expect(levelOf(value, STEPS)).toBe(level);
  });

  it("draws a usual signal visibly, and caps an extreme one", () => {
    expect(tickHeight(0, STEPS)).toBeGreaterThan(0.1);
    expect(tickHeight(3, STEPS)).toBeGreaterThan(tickHeight(1, STEPS));
    expect(tickHeight(1e6, STEPS)).toBe(1);
  });
});

describe("moveBy", () => {
  const folded = layoutStrip(590, 343);
  const single = layoutStrip(590, 1600);

  it("moves between rows when folded, and stays put at the edge", () => {
    expect(moveBy("ArrowDown", 5, 590, folded)).toBe(5 + folded.perRow);
    expect(moveBy("ArrowUp", 5, 590, folded)).toBe(5);
    expect(moveBy("ArrowDown", 589, 590, folded)).toBe(589);
  });

  it("acts like any slider in one row", () => {
    expect(moveBy("ArrowUp", 5, 590, single)).toBe(6);
    expect(moveBy("ArrowDown", 5, 590, single)).toBe(4);
    expect(moveBy("PageUp", 580, 590, single)).toBe(589);
    expect(moveBy("Home", 300, 590, single)).toBe(0);
    expect(moveBy("End", 0, 590, single)).toBe(589);
  });

  it("ignores other keys", () => {
    expect(moveBy("Tab", 5, 590, single)).toBeUndefined();
  });
});
