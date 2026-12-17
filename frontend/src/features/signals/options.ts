import type { CustomSeriesRenderItem } from "echarts";
import type { EChartsCoreOption } from "echarts/core";

import type { Gap, Measurement, Onset, PeriodRate, SignalPeriod } from "../../api/client";
import { animate, type Colours } from "../../charts/Chart";
import { asDate, day, fixed, percent, periodName, reading } from "../../lib/format";

const GRID = { left: 4, right: 12, top: 16, bottom: 4, containLabel: true };
const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export interface Range {
  low: number;
  high: number;
  /** How many values lie outside. */
  beyond: number;
}

/** A few signals hold values thousands of times the usual. Unless asked for, those stay off the
 * chart, because they would flatten everything else. */
export function rangeOf(values: readonly number[], every: boolean): Range {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (share: number) => sorted[Math.round(share * (sorted.length - 1))] ?? 0;
  const [low, high] = every ? [at(0), at(1)] : [at(0.005), at(0.995)];
  const room = (high - low) * 0.08 || Math.abs(high) * 0.05 || 1;
  // Never past the real extremes, so a signal that is always positive has no negative axis.
  const bounds =
    low === high
      ? { low: low - room, high: high + room }
      : { low: Math.max(low - room, at(0)), high: Math.min(high + room, at(1)) };
  return {
    ...bounds,
    beyond: sorted.filter((value) => value < bounds.low || value > bounds.high).length,
  };
}

/** Every part over time: passed as grey dots, failed as dark diamonds, over each period's spread. */
export function timeOption(
  measurements: readonly Measurement[],
  periods: readonly PeriodRate[],
  spread: readonly SignalPeriod[],
  range: Range,
  axis: "time" | "order" = "time",
  gaps: readonly Gap[] = [],
  changes: readonly Onset[] = [],
) {
  const ordered = axis === "order";
  const point = (m: Measurement) => {
    const at = asDate(m.tested_at).getTime();
    return [ordered ? m.part_id : at, m.value, m.part_id, at];
  };
  const bands = spread.flatMap((s) => {
    const period = periods[s.period];
    if (!period || s.low === null || s.median === null || s.high === null) return [];
    const before = periods.slice(0, s.period).reduce((sum, p) => sum + p.parts, 0);
    const [start, end] = ordered
      ? [before + 1, before + period.parts]
      : [asDate(period.start).getTime(), asDate(period.end).getTime()];
    return [[start, end, s.low, s.median, s.high]];
  });
  return (colours: Colours): EChartsCoreOption => {
    const band: CustomSeriesRenderItem = (_, api) => {
      const at = (x: number, y: number) => {
        const value = Math.min(range.high, Math.max(range.low, Number(api.value(y))));
        return api.coord([api.value(x), value]) as [number, number];
      };
      const [left, top] = at(0, 4);
      const [right, bottom] = at(1, 2);
      const [, middle] = at(0, 3);
      return {
        type: "group",
        children: [
          {
            type: "rect",
            shape: { x: left, y: top, width: right - left, height: Math.max(1, bottom - top) },
            style: { fill: colours.line, opacity: 0.55 },
          },
          {
            type: "line",
            shape: { x1: left, y1: middle, x2: right, y2: middle },
            style: { stroke: colours.muted, lineWidth: 2 },
          },
        ],
      };
    };
    return {
      animation: false,
      useUTC: true,
      grid: GRID,
      xAxis: {
        type: ordered ? "value" : "time",
        min: "dataMin",
        max: "dataMax",
        axisLine: { onZero: false },
        splitLine: { show: false },
        axisLabel: {
          formatter: (at: number) =>
            ordered ? String(Math.round(at)) : day(new Date(at).toISOString()),
          hideOverlap: true,
        },
      },
      yAxis: {
        type: "value",
        min: range.low,
        max: range.high,
        axisLabel: { formatter: reading, showMinLabel: false, showMaxLabel: false },
      },
      tooltip: {
        trigger: "item",
        formatter: ({ value, seriesName }: { value: number[]; seriesName: string }) =>
          `Part ${value[2] ?? ""}, ${seriesName}<br><b>${reading(value[1] ?? 0)}</b><br>` +
          dateTime.format(value[3]),
      },
      series: [
        {
          type: "custom",
          renderItem: band,
          data: bands,
          encode: { x: [0, 1], y: [2, 4] },
          silent: true,
          // Stretches without any part. In part order they take no room, so a line marks them.
          markArea: {
            silent: true,
            itemStyle: { color: colours.surface, borderColor: colours.line, borderWidth: 1 },
            data: ordered
              ? []
              : gaps.map((gap) => [
                  { xAxis: asDate(gap.start).getTime() },
                  { xAxis: asDate(gap.end).getTime() },
                ]),
          },
          markLine: {
            silent: true,
            symbol: "none",
            label: { show: false },
            lineStyle: { color: colours.line, type: "solid", width: 1 },
            data: [
              ...(ordered ? gaps.map((gap) => ({ xAxis: gap.next_part - 0.5 })) : []),
              ...changes.map((change) => ({
                xAxis: ordered ? change.part : asDate(change.date).getTime(),
                lineStyle: { color: colours.accent, width: 2, type: "dashed" },
              })),
            ],
          },
        },
        {
          name: "passed",
          type: "scatter",
          symbolSize: 4,
          color: colours["shift-0"],
          data: measurements.filter((m) => !m.failed).map(point),
        },
        {
          name: "failed",
          type: "scatter",
          symbol: "diamond",
          symbolSize: 10,
          color: colours.ink,
          itemStyle: { borderColor: colours.surface, borderWidth: 1 },
          data: measurements.filter((m) => m.failed).map(point),
        },
      ],
    };
  };
}

const BINS = 24;

/** The share of passed and of failed parts in each slice of the range. */
export function shareByBin(measurements: readonly Measurement[], range: Range) {
  const width = (range.high - range.low) / BINS;
  const shares = (failed: boolean) => {
    const group = measurements.filter((m) => m.failed === failed);
    const counts = Array.from({ length: BINS }, () => 0);
    for (const { value } of group) {
      if (value < range.low || value > range.high) continue;
      const bin = Math.min(BINS - 1, Math.floor((value - range.low) / width));
      counts[bin] = (counts[bin] ?? 0) + 1;
    }
    return counts.map((n) => n / Math.max(1, group.length));
  };
  return {
    from: Array.from({ length: BINS }, (_, bin) => range.low + bin * width),
    width,
    passed: shares(false),
    failed: shares(true),
  };
}

export function spreadOption(bins: ReturnType<typeof shareByBin>) {
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: {
      type: "category",
      data: bins.from.map((from) => reading(from + bins.width / 2)),
      axisLabel: { hideOverlap: true },
    },
    yAxis: { type: "value", axisLabel: { formatter: (v: number) => `${Math.round(v * 100)}%` } },
    tooltip: {
      trigger: "axis",
      formatter: ([first]: { dataIndex: number }[]) => {
        const bin = first?.dataIndex ?? 0;
        const from = bins.from[bin] ?? 0;
        return (
          `${reading(from)} to ${reading(from + bins.width)}<br>` +
          `${percent(bins.passed[bin] ?? 0)} of passed parts<br>` +
          `<b>${percent(bins.failed[bin] ?? 0)}</b> of failed parts`
        );
      },
    },
    series: [
      { type: "bar", color: colours["shift-0"], barCategoryGap: "8%", data: bins.passed },
      {
        type: "line",
        step: "middle",
        symbol: "none",
        color: colours.ink,
        lineStyle: { width: 2 },
        data: bins.failed,
      },
    ],
  });
}

export function driftOption(spread: readonly SignalPeriod[], threshold: number) {
  const compared = spread.filter((s) => s.shift_index !== null);
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: { type: "category", data: compared.map((s) => periodName(s.period)) },
    // Room for the threshold even when every shift is small.
    yAxis: {
      type: "value",
      min: 0,
      max: ({ max }: { max: number }) => (max < threshold ? threshold * 1.25 : null),
    },
    tooltip: {
      trigger: "axis",
      formatter: ([first]: { dataIndex: number }[]) => {
        const s = first && compared[first.dataIndex];
        if (!s) return "";
        const result = s.shifted ? "shifted" : "did not shift";
        return `${periodName(s.period)}<br><b>${fixed(s.shift_index ?? 0, 2)}</b>, ${result}`;
      },
    },
    series: [
      {
        type: "bar",
        barMaxWidth: 28,
        data: compared.map((s) => ({
          value: s.shift_index,
          itemStyle: {
            color: colours[s.shifted ? "shift-3" : "shift-0"],
            borderRadius: [3, 3, 0, 0],
          },
        })),
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { color: colours.muted, type: "dashed" },
          label: { show: false },
          data: [{ yAxis: threshold }],
        },
      },
    ],
  });
}
