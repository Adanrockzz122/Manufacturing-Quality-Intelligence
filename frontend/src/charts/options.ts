import type { CustomSeriesRenderItem } from "echarts";
import type { EChartsCoreOption } from "echarts/core";

import type { PeriodRate, Shift, Week } from "../api/client";
import { count, day, percent, periodName, span } from "../lib/format";
import { animate, type Colours } from "./Chart";

const GRID = { left: 4, right: 12, top: 16, bottom: 4, containLabel: true };

/** The end of the chart where a label on the average has more room above or below the rates. */
function quieterEnd(periods: readonly PeriodRate[], average: number) {
  const room = (p: PeriodRate | undefined) =>
    p ? Math.max(0, p.low - average, average - p.high) : 0;
  return room(periods[0]) > room(periods.at(-1)) ? "insideStartTop" : "insideEndTop";
}

/** Colour means "changed", so a plain rate is drawn in ink and its uncertainty in grey. */
export function rateOption(periods: readonly PeriodRate[], selected = -1) {
  const average =
    periods.reduce((sum, p) => sum + p.failures, 0) /
    Math.max(
      1,
      periods.reduce((sum, p) => sum + p.parts, 0),
    );
  const interval: CustomSeriesRenderItem = (_, api) => {
    const x = api.value(0);
    const low = api.coord([x, api.value(1)]);
    const high = api.coord([x, api.value(2)]);
    return {
      type: "line",
      shape: { x1: low[0], y1: low[1], x2: high[0], y2: high[1] },
      style: { stroke: api.visual("color"), lineWidth: 2 },
    };
  };
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: { type: "category", data: periods.map((p) => day(p.start)) },
    yAxis: { type: "value", min: 0, axisLabel: { formatter: (v: number) => `${v * 100}%` } },
    tooltip: {
      trigger: "axis",
      formatter: ([first]: { dataIndex: number }[]) => {
        const p = first && periods[first.dataIndex];
        return p
          ? `${periodName(p.period)}, ${span(p.start, p.end)}<br><b>${percent(p.rate)}</b> failed<br>` +
              `${percent(p.low)} to ${percent(p.high)} (95% interval)<br>` +
              `${count(p.failures)} of ${count(p.parts)} parts`
          : "";
      },
    },
    series: [
      {
        type: "custom",
        renderItem: interval,
        color: colours.muted,
        data: periods.map((p, i) => [i, p.low, p.high]),
        encode: { x: 0, y: [1, 2] },
        silent: true,
      },
      {
        type: "line",
        color: colours.ink,
        symbol: "circle",
        symbolSize: 9,
        lineStyle: { width: 2 },
        data: periods.map((p, index) =>
          index === selected
            ? { value: p.rate, symbolSize: 13, itemStyle: { color: colours.accent } }
            : p.rate,
        ),
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { color: colours.muted, type: "dashed" },
          label: {
            position: quieterEnd(periods, average),
            formatter: `Average ${percent(average)}`,
            color: colours.muted,
          },
          data: [{ yAxis: average }],
        },
      },
    ],
  });
}

export function shiftOption(shifts: readonly Shift[], selected?: number) {
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: { type: "category", data: shifts.map((s) => periodName(s.period)) },
    yAxis: { type: "value", min: 0, axisLabel: { formatter: (v: number) => `${v * 100}%` } },
    tooltip: {
      trigger: "axis",
      formatter: ([first]: { dataIndex: number }[]) => {
        const s = first && shifts[first.dataIndex];
        return s
          ? `${periodName(s.period)}<br><b>${percent(s.shifted / s.compared)}</b> of signals shifted<br>` +
              `${count(s.shifted)} of ${count(s.compared)} compared`
          : "";
      },
    },
    series: [
      {
        type: "bar",
        color: colours["shift-3"],
        barMaxWidth: 28,
        itemStyle: { borderRadius: [3, 3, 0, 0] },
        data: shifts.map((s) => ({
          value: s.shifted / s.compared,
          itemStyle: { opacity: selected === undefined || s.period === selected ? 1 : 0.45 },
        })),
      },
    ],
  });
}

/** Failure rates by calendar week. A week with few parts gets a small dot, as it deserves. */
export function weekOption(weeks: readonly Week[]) {
  const most = Math.max(1, ...weeks.map((w) => w.parts));
  const interval: CustomSeriesRenderItem = (_, api) => {
    const x = api.value(0);
    const low = api.coord([x, api.value(1)]);
    const high = api.coord([x, api.value(2)]);
    return {
      type: "line",
      shape: { x1: low[0], y1: low[1], x2: high[0], y2: high[1] },
      style: { stroke: api.visual("color"), lineWidth: 2 },
    };
  };
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: { type: "category", data: weeks.map((w) => day(w.week)) },
    yAxis: { type: "value", min: 0, axisLabel: { formatter: (v: number) => percentAxis(v) } },
    tooltip: {
      trigger: "axis",
      formatter: ([first]: { dataIndex: number }[]) => {
        const w = first && weeks[first.dataIndex];
        return w
          ? `Week from ${day(w.week)}<br><b>${percent(w.rate)}</b> failed<br>` +
              `${percent(w.low)} to ${percent(w.high)} (95% interval)<br>` +
              `${count(w.failures)} of ${count(w.parts)} parts`
          : "";
      },
    },
    series: [
      {
        type: "custom",
        renderItem: interval,
        color: colours.muted,
        data: weeks.map((w, i) => [i, w.low, w.high]),
        encode: { x: 0, y: [1, 2] },
        silent: true,
      },
      {
        type: "scatter",
        color: colours.ink,
        itemStyle: { opacity: 1 },
        data: weeks.map((w) => ({ value: w.rate, symbolSize: 4 + 9 * Math.sqrt(w.parts / most) })),
      },
    ],
  });
}

const percentAxis = (value: number) => `${Math.round(value * 100)}%`;
