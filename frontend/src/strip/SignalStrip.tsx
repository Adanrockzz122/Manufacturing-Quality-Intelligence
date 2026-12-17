import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { readTokens, useAppearance } from "../app/theme";
import {
  indexAt,
  layoutStrip,
  levelOf,
  moveBy,
  positionOf,
  ROW_GAP,
  ROW_HEIGHT,
  tickHeight,
  type Level,
  type Steps,
} from "./layout";

const LEVELS = [0, 1, 2, 3, 4] as const;
const SHIFT_TOKENS = ["shift-0", "shift-1", "shift-2", "shift-3", "shift-4"] as const;

export interface StripSignal {
  signal: string;
  /** Distance from usual, in the unit the steps use. Null means there is none, and shows as a gap. */
  value: number | null;
  /** Keeps the tick grey whatever its height, because the distance may be chance. */
  unclear?: boolean;
  /** Why this one value is empty, if it differs from the rest. */
  gap?: string;
}

interface Props {
  label: string;
  signals: readonly StripSignal[];
  /** Where each colour step begins. */
  steps: Steps;
  /** Says a value in words, such as "2.4 spreads above usual". */
  describe: (value: number, index: number) => string;
  /** Why a value is empty. */
  gap?: string;
  /** Replaces the list of colour steps. */
  legend?: readonly LegendEntry[];
  /** Shown beside the selected signal, for example a link to it. */
  action?: ReactNode;
  selected: number;
  onSelect: (index: number) => void;
}

/** One tick per signal, in file order. Neighbours are not physically related. */
export function SignalStrip({
  label,
  signals,
  steps,
  describe,
  gap = "not measured",
  legend = stepLegend(steps),
  action,
  selected,
  onSelect,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const appearance = useAppearance();
  const layout = layoutStrip(signals.length, width || 1);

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
    if (canvas.current && width > 0) draw(canvas.current, signals, steps, width);
  }, [signals, steps, width, appearance]);

  const say = (index: number) => {
    const item = signals[index];
    if (!item) return "";
    return `${item.signal}, ${item.value === null ? (item.gap ?? gap) : describe(item.value, index)}`;
  };
  const shown = hovered ?? selected;
  const item = signals[shown];
  const missing = signals.filter((s) => s.value === null).length;
  const at = positionOf(selected, layout);
  const over = hovered === null ? null : positionOf(hovered, layout);

  return (
    <div>
      <div className="mb-2 flex min-h-6 flex-wrap items-baseline gap-x-3 text-sm">
        <span className="contents" aria-hidden="true">
          <span className="font-mono text-md font-medium">{item?.signal}</span>
          <span className="text-muted">
            {item && (item.value === null ? (item.gap ?? gap) : describe(item.value, shown))}
          </span>
        </span>
        {action}
      </div>
      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={signals.length}
        aria-valuenow={selected + 1}
        aria-valuetext={say(selected)}
        className="relative cursor-crosshair"
        style={{ height: layout.height }}
        onKeyDown={(event) => {
          const next = moveBy(event.key, selected, signals.length, layout);
          if (next === undefined) return;
          event.preventDefault();
          setHovered(null);
          onSelect(next);
        }}
        onPointerMove={(event) => {
          const area = event.currentTarget.getBoundingClientRect();
          setHovered(
            indexAt(event.clientX - area.left, event.clientY - area.top, signals.length, layout),
          );
        }}
        onPointerLeave={() => {
          setHovered(null);
        }}
        onClick={(event) => {
          const area = event.currentTarget.getBoundingClientRect();
          onSelect(
            indexAt(event.clientX - area.left, event.clientY - area.top, signals.length, layout),
          );
        }}
      >
        <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />
        {over && (
          <span
            className="pointer-events-none absolute w-px bg-muted"
            style={{ left: over.x, top: over.y, height: ROW_HEIGHT }}
          />
        )}
        <span
          className="pointer-events-none absolute size-0 border-x-5 border-b-7 border-x-transparent border-b-accent"
          style={{ left: at.x - 4, top: at.y + ROW_HEIGHT + 2 }}
        />
        {Array.from({ length: layout.rows }, (_, row) => {
          const first = signals[row * layout.perRow]?.signal;
          const last =
            signals[Math.min((row + 1) * layout.perRow, signals.length) - 1]?.signal ?? "";
          return (
            <span
              key={first}
              className="pointer-events-none absolute inset-x-0 flex justify-between font-mono text-xs text-muted"
              style={{ top: row * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT + 3 }}
              aria-hidden="true"
            >
              <span
                className={at.y / (ROW_HEIGHT + ROW_GAP) === row && at.x < 40 ? "invisible" : ""}
              >
                {first}
              </span>
              <span
                className={
                  at.y / (ROW_HEIGHT + ROW_GAP) === row && at.x > width - 40 ? "invisible" : ""
                }
              >
                {last}
              </span>
            </span>
          );
        })}
      </div>
      <Legend entries={legend} gap={gap} missing={missing} />
    </div>
  );
}

const SWATCH = ["bg-shift-0", "bg-shift-1", "bg-shift-2", "bg-shift-3", "bg-shift-4"] as const;
const SWATCH_HEIGHT = [5, 7, 9, 11, 13] as const;

export interface LegendEntry {
  level: Level;
  text: string;
}

function stepLegend(steps: Steps): LegendEntry[] {
  return LEVELS.map((level) => ({
    level,
    text:
      level === 0
        ? `under ${steps[0]}`
        : level === 4
          ? `${steps[3]} or more`
          : `${steps[level - 1]} to ${steps[level]}`,
  }));
}

function Legend({
  entries,
  gap,
  missing,
}: {
  entries: readonly LegendEntry[];
  gap: string;
  missing: number;
}) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {entries.map(({ level, text }) => (
        <li key={level} className="flex items-end gap-1.5">
          <span
            className={`mb-0.5 w-1 ${SWATCH[level]}`}
            style={{ height: SWATCH_HEIGHT[level] }}
            aria-hidden="true"
          />
          {text}
        </li>
      ))}
      {missing > 0 && (
        <li>
          Gap: {gap} ({missing})
        </li>
      )}
    </ul>
  );
}

function draw(
  canvas: HTMLCanvasElement,
  signals: readonly StripSignal[],
  steps: Steps,
  width: number,
) {
  const layout = layoutStrip(signals.length, width);
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(layout.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return;
  const colours = readTokens([...SHIFT_TOKENS, "line"]);

  context.fillStyle = colours.line;
  for (let row = 0; row < layout.rows; row++) {
    const y = row * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT;
    context.fillRect(0, Math.round(y * scale), canvas.width, Math.max(1, Math.round(scale)));
  }

  // Edges are snapped to whole device pixels, or thin ticks would blur unevenly.
  const thick = Math.max(1, Math.floor(Math.min(layout.pitch * 0.6, 3) * scale));
  signals.forEach(({ value, unclear }, index) => {
    if (value === null) return;
    const { x, y } = positionOf(index, layout);
    const tall = Math.round(tickHeight(value, steps) * ROW_HEIGHT * scale);
    context.fillStyle = colours[SHIFT_TOKENS[unclear ? 0 : levelOf(value, steps)]];
    context.fillRect(
      Math.round(x * scale),
      Math.round((y + ROW_HEIGHT) * scale) - tall,
      thick,
      tall,
    );
  });
}
