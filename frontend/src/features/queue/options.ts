import type { EChartsCoreOption } from "echarts/core";

import type { CapacityPoint, Reason } from "../../api/client";
import { animate, type Colours } from "../../charts/Chart";
import { count, fixed, signed } from "../../lib/format";

const GRID = { left: 4, right: 12, top: 16, bottom: 4, containLabel: true };

/** What an amount of inspection finds: as the model expects, at random, and really, if shown. */
export function capacityOption(
  curve: readonly CapacityPoint[],
  inspected: number,
  failures: number,
  showResults: boolean,
) {
  const random = (n: number) => (failures * n) / Math.max(1, curve.length);
  const line = (data: [number, number][]) => ({ type: "line", symbol: "none", data });
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: { type: "value", min: 0, max: curve.length, splitLine: { show: false } },
    yAxis: { type: "value", min: 0 },
    tooltip: {
      trigger: "axis",
      formatter: ([first]: { value: [number, number] }[]) => {
        const point = first && curve[first.value[0] - 1];
        if (!point) return "";
        return (
          `${count(point.inspected)} inspected<br>` +
          (showResults ? `<b>${count(point.actually_found)}</b> failures really found<br>` : "") +
          `${fixed(point.expected_found, 1)} expected by the model` +
          (showResults ? `<br>${fixed(random(point.inspected), 1)} by picking at random` : "")
        );
      },
    },
    series: [
      {
        ...line(curve.map((p) => [p.inspected, p.expected_found])),
        color: colours.muted,
        lineStyle: { width: 2, type: "dashed" },
        markLine: {
          silent: true,
          symbol: "none",
          animation: false,
          lineStyle: { color: colours.accent, type: "solid", width: 1 },
          label: { show: false },
          data: [{ xAxis: inspected }],
        },
      },
      {
        ...line(showResults ? curve.map((p) => [p.inspected, random(p.inspected)]) : []),
        color: colours.muted,
        lineStyle: { width: 1 },
      },
      {
        ...line(showResults ? curve.map((p) => [p.inspected, p.actually_found]) : []),
        color: colours.ink,
        lineStyle: { width: 2 },
        step: "end",
      },
    ],
  });
}

/** Contributions either side of zero. Direction carries the meaning, so one ink is enough. */
export function reasonsOption(reasons: readonly Reason[]) {
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: GRID,
    xAxis: { type: "value", axisLabel: { formatter: (v: number) => signed(v) } },
    yAxis: {
      type: "category",
      inverse: true,
      data: reasons.map((r) => r.signal),
      axisLabel: { fontFamily: "IBM Plex Mono, monospace" },
      axisLine: { show: false },
    },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "none" },
      formatter: ([first]: { dataIndex: number }[]) => {
        const reason = first && reasons[first.dataIndex];
        return reason
          ? `${reason.signal}<br><b>${signed(reason.contribution)}</b>, ` +
              (reason.contribution > 0 ? "raised the score" : "lowered the score")
          : "";
      },
    },
    series: [
      {
        type: "bar",
        barMaxWidth: 16,
        color: colours.muted,
        data: reasons.map((r) => ({
          value: r.contribution,
          itemStyle: { borderRadius: r.contribution > 0 ? [0, 3, 3, 0] : [3, 0, 0, 3] },
        })),
      },
    ],
  });
}
