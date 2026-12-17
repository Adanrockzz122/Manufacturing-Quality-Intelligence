import { useLayoutEffect, useRef, useState } from "react";

import { readTokens, useAppearance } from "../../app/theme";
import { levelOf, type Steps } from "../../strip/layout";

const SHIFTS = ["shift-0", "shift-1", "shift-2", "shift-3", "shift-4"] as const;
const ROW = 30;
const GAP = 3;

interface Props {
  label: string;
  /** Column by column. Null is a gap. */
  cells: readonly (readonly (number | null)[])[];
  rowNames: readonly string[];
  steps: Steps;
  /** Says one cell in words. */
  describe: (column: number, row: number) => string;
  column: number;
  row: number;
  onSelect: (column: number, row: number) => void;
  /** What a thin line means. */
  quiet?: string;
}

/** A dense grid with one selected cell. Arrow keys move through it, and each cell is spoken. */
export function Heat({
  label,
  cells,
  rowNames,
  steps,
  describe,
  column,
  row,
  onSelect,
  quiet = "did not shift, or nothing to compare with",
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [over, setOver] = useState<[number, number] | null>(null);
  const appearance = useAppearance();
  const rows = rowNames.length;
  const height = rows * (ROW + GAP);
  const pitch = width / Math.max(1, cells.length);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => {
      setWidth(element.clientWidth);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || width === 0) return;
    const scale = window.devicePixelRatio || 1;
    element.width = Math.round(width * scale);
    element.height = Math.round(height * scale);
    const colours = readTokens([...SHIFTS, "line"]);
    cells.forEach((values, c) => {
      const left = Math.round(c * pitch * scale);
      const right = Math.max(left + 1, Math.round((c + 1) * pitch * scale));
      values.forEach((value, r) => {
        const level = value === null ? 0 : levelOf(value, steps);
        context.fillStyle = level === 0 ? colours.line : colours[SHIFTS[level]];
        // Height repeats what colour says. Cells that did not shift are a thin line.
        const share = level === 0 ? 0.06 : 0.25 + level * 0.1875;
        const tall = Math.round(ROW * scale * share);
        const bottom = Math.round((r * (ROW + GAP) + ROW) * scale);
        context.fillRect(left, bottom - tall, right - left, tall);
      });
    });
  }, [cells, steps, width, height, pitch, appearance]);

  const at = (event: React.PointerEvent | React.MouseEvent): [number, number] => {
    const area = event.currentTarget.getBoundingClientRect();
    const c = Math.floor((event.clientX - area.left) / pitch);
    const r = Math.floor((event.clientY - area.top) / (ROW + GAP));
    return [clamp(c, cells.length - 1), clamp(r, rows - 1)];
  };
  const [c, r] = over ?? [column, row];

  return (
    <div>
      <p className="mb-2 min-h-6 text-sm" aria-hidden="true">
        {describe(c, r)}
      </p>
      <div className="overflow-x-auto pt-0.5 pb-2">
        <div className="flex min-w-160">
          <ul className="w-32 shrink-0 text-xs text-muted" aria-hidden="true">
            {rowNames.map((name, index) => (
              <li
                key={name}
                className={`flex items-end pb-0.5 ${index === row ? "font-medium text-ink" : ""}`}
                style={{ height: ROW, marginBottom: GAP }}
              >
                {name}
              </li>
            ))}
          </ul>
          <div
            ref={box}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-valuemin={1}
            aria-valuemax={Math.max(1, cells.length * rows)}
            aria-valuenow={row * cells.length + column + 1}
            aria-valuetext={describe(column, row)}
            className="relative grow cursor-crosshair"
            style={{ height }}
            onKeyDown={(event) => {
              const next = move(event.key, column, row);
              if (!next) return;
              event.preventDefault();
              setOver(null);
              onSelect(clamp(next[0], cells.length - 1), clamp(next[1], rows - 1));
            }}
            onPointerMove={(event) => {
              setOver(at(event));
            }}
            onPointerLeave={() => {
              setOver(null);
            }}
            onClick={(event) => {
              onSelect(...at(event));
            }}
          >
            <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />
            <span
              className="pointer-events-none absolute outline-2 outline-accent"
              style={{
                left: column * pitch,
                top: row * (ROW + GAP),
                width: Math.max(2, pitch),
                height: ROW,
              }}
            />
          </div>
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li>Thin line: {quiet}</li>
        {steps.map((step, index) => (
          <li key={step} className="flex items-center gap-1.5">
            <span className={`size-2.5 ${SWATCH[index] ?? ""}`} aria-hidden="true" />
            {index === steps.length - 1
              ? `${step} or more`
              : `${step} to ${String(steps[index + 1])}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

const SWATCH = ["bg-shift-1", "bg-shift-2", "bg-shift-3", "bg-shift-4"];
const clamp = (value: number, high: number) => Math.min(high, Math.max(0, value));

function move(key: string, column: number, row: number): [number, number] | undefined {
  switch (key) {
    case "ArrowLeft":
      return [column - 1, row];
    case "ArrowRight":
      return [column + 1, row];
    case "ArrowUp":
      return [column, row - 1];
    case "ArrowDown":
      return [column, row + 1];
    case "PageUp":
      return [column + 25, row];
    case "PageDown":
      return [column - 25, row];
    case "Home":
      return [0, row];
    case "End":
      return [Number.MAX_SAFE_INTEGER, row];
    default:
      return undefined;
  }
}
