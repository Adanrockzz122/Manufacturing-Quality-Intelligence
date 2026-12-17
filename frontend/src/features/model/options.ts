import type { CustomSeriesRenderItem } from "echarts";
import type { EChartsCoreOption } from "echarts/core";

import type { CalibrationGroup, CapacityPoint, Evidence, Health } from "../../api/client";
import { animate, type Colours } from "../../charts/Chart";
import { count, fixed, percent } from "../../lib/format";

const GRID = { left: 4, right: 16, top: 16, bottom: 4, containLabel: true };
const asPercent = (value: number) => `${Math.round(value * 100)}%`;

export const SOURCES: Record<Evidence["source"], string> = {
  validation: "Development",
  later_windows: "Two later windows",
  holdout: "Final holdout",
};

export const SCORERS: Record<string, string> = {
  window_1: "First later window",
  window_2: "Second later window",
  holdout: "Final holdout",
};

/** A line from low to high. `flip` draws it along the x axis. */
const interval =
  (flip: boolean): CustomSeriesRenderItem =>
  (_, api) => {
    const at = api.value(0);
    const point = (value: number | string) => api.coord(flip ? [value, at] : [at, value]);
    const low = point(api.value(1));
    const high = point(api.value(2));
    return {
      type: "line",
      shape: { x1: low[0], y1: low[1], x2: high[0], y2: high[1] },
      style: { stroke: api.visual("color"), lineWidth: 3 },
    };
  };

const reference = (
  colours: Colours,
  at: { xAxis: number } | { yAxis: number },
  label: string,
  position: "start" | "insideStartTop",
) => ({
  silent: true,
  symbol: "none",
  animation: false,
  lineStyle: { color: colours.ink, type: "solid", width: 1 },
  label: { formatter: label, color: colours.muted, position },
  data: [at],
});

/** The same measure on three sets of parts, against chance. */
export function evidenceOption(evidence: readonly Evidence[]) {
  return (colours: Colours): EChartsCoreOption => ({
    animation: false,
    grid: { ...GRID, top: 24 },
    xAxis: {
      type: "value",
      min: 0.3,
      max: 0.9,
      axisLabel: { formatter: (v: number) => fixed(v, 1) },
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: evidence.map((e) => SOURCES[e.source]),
      axisLabel: { color: colours.ink },
    },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "none" },
      formatter: ([first]: { dataIndex: number }[]) => {
        const e = first && evidence[first.dataIndex];
        return e
          ? `${SOURCES[e.source]}<br><b>${fixed(e.roc_auc.value, 3)}</b> ` +
              `(${fixed(e.roc_auc.low, 3)} to ${fixed(e.roc_auc.high, 3)})<br>` +
              `${count(e.failures)} failures in ${count(e.parts)} parts`
          : "";
      },
    },
    series: [
      {
        type: "custom",
        renderItem: interval(true),
        color: colours.muted,
        data: evidence.map((e, index) => [index, e.roc_auc.low, e.roc_auc.high]),
        encode: { x: [1, 2], y: 0 },
        silent: true,
      },
      {
        type: "scatter",
        symbolSize: 13,
        color: colours.ink,
        itemStyle: { borderColor: colours.surface, borderWidth: 2, opacity: 1 },
        data: evidence.map((e, index) => [e.roc_auc.value, index]),
        markLine: reference(colours, { xAxis: 0.5 }, "Chance", "start"),
      },
    ],
  });
}

/** What was predicted against what happened, as production moved on. */
export function healthOption(health: readonly Health[]) {
  const name = (h: Health) => SCORERS[h.scored_by] ?? h.scored_by;
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: {
      type: "category",
      data: health.map(name),
      axisLabel: { interval: 0, width: 90, overflow: "break" },
    },
    yAxis: { type: "value", min: 0, axisLabel: { formatter: asPercent } },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "none" },
      formatter: ([first]: { dataIndex: number }[]) => {
        const h = first && health[first.dataIndex];
        return h
          ? `${name(h)}<br>${percent(h.predicted_rate)} predicted<br>` +
              `<b>${percent(h.actual_rate)}</b> failed (${count(h.failures)} of ${count(h.parts)})`
          : "";
      },
    },
    series: [
      {
        type: "bar",
        barMaxWidth: 28,
        color: colours["shift-0"],
        itemStyle: { borderRadius: [3, 3, 0, 0] },
        data: health.map((h) => h.predicted_rate),
      },
      {
        type: "bar",
        barMaxWidth: 28,
        barGap: "10%",
        color: colours.ink,
        itemStyle: { borderRadius: [3, 3, 0, 0] },
        data: health.map((h) => h.actual_rate),
      },
    ],
  });
}

/** Points on the diagonal would mean the scores can be read as probabilities. */
export function calibrationOption(groups: readonly CalibrationGroup[]) {
  const limit = Math.ceil(Math.max(0.1, ...groups.flatMap((g) => [g.high, g.predicted])) * 20) / 20;
  return (colours: Colours): EChartsCoreOption => ({
    animation: false,
    grid: GRID,
    xAxis: { type: "value", min: 0, max: limit, axisLabel: { formatter: asPercent } },
    yAxis: { type: "value", min: 0, max: limit, axisLabel: { formatter: asPercent } },
    tooltip: {
      trigger: "item",
      formatter: ({ dataIndex }: { dataIndex: number }) => {
        const g = groups[dataIndex];
        return g
          ? `${percent(g.predicted)} predicted<br><b>${percent(g.rate)}</b> failed ` +
              `(${percent(g.low)} to ${percent(g.high)})<br>${count(g.failures)} of ${count(g.parts)} parts`
          : "";
      },
    },
    series: [
      {
        type: "line",
        symbol: "none",
        silent: true,
        tooltip: { show: false },
        color: colours.muted,
        lineStyle: { width: 1, type: "dashed" },
        data: [
          [0, 0],
          [limit, limit],
        ],
      },
      {
        type: "custom",
        renderItem: interval(false),
        color: colours.muted,
        data: groups.map((g) => [g.predicted, g.low, g.high]),
        encode: { x: 0, y: [1, 2] },
        silent: true,
      },
      {
        type: "scatter",
        symbolSize: 11,
        color: colours.ink,
        itemStyle: { borderColor: colours.surface, borderWidth: 2, opacity: 1 },
        data: groups.map((g) => [g.predicted, g.rate]),
      },
    ],
  });
}

/** Precision against recall, read off the ranking one part at a time. */
export function precisionRecall(capacity: readonly CapacityPoint[]) {
  const failures = capacity.at(-1)?.actually_found ?? 0;
  return capacity.map((p) => ({
    inspected: p.inspected,
    recall: p.actually_found / Math.max(1, failures),
    precision: p.actually_found / p.inspected,
  }));
}

export function precisionOption(capacity: readonly CapacityPoint[]) {
  const points = precisionRecall(capacity);
  const share = points.at(-1)?.precision ?? 0;
  return (colours: Colours): EChartsCoreOption => ({
    animation: false,
    grid: GRID,
    xAxis: { type: "value", min: 0, max: 1, axisLabel: { formatter: asPercent } },
    yAxis: { type: "value", min: 0, axisLabel: { formatter: asPercent } },
    tooltip: {
      trigger: "axis",
      formatter: ([first]: { dataIndex: number }[]) => {
        const p = first && points[first.dataIndex];
        return p
          ? `${count(p.inspected)} riskiest parts<br>${percent(p.recall)} of failures found<br>` +
              `<b>${percent(p.precision)}</b> of those parts failed`
          : "";
      },
    },
    series: [
      {
        type: "line",
        symbol: "none",
        color: colours.ink,
        lineStyle: { width: 2 },
        data: points.map((p) => [p.recall, p.precision]),
        markLine: reference(colours, { yAxis: share }, "Chance", "insideStartTop"),
      },
    ],
  });
}
