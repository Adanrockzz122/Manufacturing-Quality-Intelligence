import type { EChartsCoreOption } from "echarts/core";

import { animate, type Colours } from "./Chart";

const GRID = { left: 4, right: 20, top: 22, bottom: 4, containLabel: true };

/** Plain bars in grey: an amount, with nothing about it unusual. */
export function barOption(
  bars: readonly { name: string; value: number; strong?: boolean }[],
  say: (value: number) => string,
  mark?: { value: number; name: string },
) {
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: { type: "category", data: bars.map((b) => b.name), axisLabel: { hideOverlap: true } },
    yAxis: { type: "value" },
    tooltip: {
      trigger: "axis",
      formatter: ([first]: { dataIndex: number }[]) => {
        const bar = first && bars[first.dataIndex];
        return bar ? `${bar.name}<br><b>${say(bar.value)}</b>` : "";
      },
    },
    series: [
      {
        type: "bar",
        barMaxWidth: 28,
        data: bars.map((b) => ({
          value: b.value,
          itemStyle: { color: colours[b.strong ? "shift-3" : "shift-0"] },
        })),
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { color: colours.muted, type: "dashed" },
          label: { color: colours.muted, formatter: "{b}", position: "insideEndTop" },
          data: mark ? [{ yAxis: mark.value, name: mark.name }] : [],
        },
      },
    ],
  });
}

export interface Line {
  name: string;
  /** Extra numbers after the first two are passed on to a click. */
  points: readonly (readonly (number | null)[])[];
  look?: keyof typeof LOOKS;
  dashed?: boolean;
  /** Dots instead of a line. */
  dots?: boolean;
  diamonds?: boolean;
  step?: boolean;
  width?: number;
}

interface Settings {
  x: (value: number) => string;
  y: (value: number) => string;
  /** Straight lines across or down the chart, each with a name. */
  marks?: readonly { x?: number; y?: number; name?: string }[];
  /** Shaded stretches of the horizontal axis. */
  bands?: readonly { from: number; to: number; name?: string }[];
  min?: number;
  max?: number;
  time?: boolean;
  /** Whether the vertical axis must include zero. */
  zero?: boolean;
}

const LOOKS = {
  ink: "ink",
  muted: "muted",
  accent: "accent",
  grey: "shift-0",
  shift: "shift-3",
} as const;

/** Names of two upright lines that stand close together point away from each other. */
function sideOf(x: number, marks: NonNullable<Settings["marks"]>, lines: readonly Line[]) {
  const across = lines.flatMap((line) => line.points.map(([at]) => at ?? 0));
  const near = 0.25 * (Math.max(...across) - Math.min(...across));
  const others = marks.flatMap((mark) =>
    mark.x !== undefined && mark.x !== x && Math.abs(mark.x - x) < near ? [mark.x] : [],
  );
  if (others.length === 0) return "center";
  return others.every((other) => other > x) ? "right" : "left";
}

/** One or more lines over a numeric or time axis. */
export function linesOption(lines: readonly Line[], settings: Settings) {
  const { x, y, marks = [], bands = [], min, max, time = false, zero = false } = settings;
  return (colours: Colours): EChartsCoreOption => ({
    animation: false,
    useUTC: true,
    grid: GRID,
    xAxis: {
      type: time ? "time" : "value",
      min: "dataMin",
      max: "dataMax",
      axisLine: { onZero: false },
      axisLabel: { formatter: x, hideOverlap: true },
      splitLine: { show: false },
    },
    yAxis: { type: "value", min, max, scale: !zero, axisLabel: { formatter: y } },
    tooltip: {
      trigger: "item",
      formatter: ({ value, seriesName }: { value: [number, number]; seriesName: string }) =>
        `${seriesName}<br>${x(value[0])}<br><b>${y(value[1])}</b>`,
    },
    series: lines.map((line, index) => ({
      name: line.name,
      type: line.dots ? "scatter" : "line",
      color: colours[LOOKS[line.look ?? "ink"]],
      symbol: line.diamonds ? "diamond" : "circle",
      symbolSize: line.dots ? (line.diamonds ? 10 : 5) : 6,
      showSymbol: line.points.length < 40,
      step: line.step ? "end" : false,
      lineStyle: { width: line.width ?? 2, type: line.dashed ? "dashed" : "solid" },
      data: line.points.map((point) => [...point]),
      ...(index === 0 && {
        markLine: {
          silent: true,
          symbol: "none",
          animation: false,
          lineStyle: { color: colours.muted, type: "dashed", width: 1 },
          label: { color: colours.muted, formatter: "{b}", position: "insideEndTop" },
          data: marks.map(({ name = "", ...at }) =>
            at.x === undefined
              ? { yAxis: at.y, name }
              : {
                  xAxis: at.x,
                  name,
                  label: { position: "end", align: sideOf(at.x, marks, lines) },
                },
          ),
        },
        markArea: {
          silent: true,
          itemStyle: { color: colours.line, opacity: 0.5 },
          label: { color: colours.muted, position: "insideTop", fontSize: 11 },
          data: bands.map((b) => [{ xAxis: b.from, name: b.name ?? "" }, { xAxis: b.to }]),
        },
      }),
    })),
  });
}
