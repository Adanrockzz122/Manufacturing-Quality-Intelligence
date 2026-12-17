import type { EChartsCoreOption } from "echarts/core";

import type { SimulationResponse } from "../../api/client";
import { animate, type Colours } from "../../charts/Chart";
import { percent } from "../../lib/format";
import { amount } from "./policy";
import { savingAt } from "./saving";

/** The saving for every share of failures found, with the model's result and random choice on it. */
export function sensitivityOption(result: SimulationResponse) {
  const { assumptions, recall, break_even_recall: needed } = result;
  const at = (found: number): [number, number] => [found, savingAt(assumptions, found)];
  return (colours: Colours): EChartsCoreOption => ({
    animation: animate(),
    animationDuration: 180,
    grid: { left: 4, right: 16, top: 24, bottom: 4, containLabel: true },
    xAxis: {
      type: "value",
      min: 0,
      max: 1,
      axisLine: { onZero: false },
      axisLabel: { formatter: (v: number) => `${Math.round(v * 100)}%` },
    },
    yAxis: { type: "value", axisLabel: { formatter: amount } },
    tooltip: {
      trigger: "item",
      formatter: ({ value, seriesName }: { value: [number, number]; seriesName: string }) =>
        `${seriesName}<br>${percent(value[0])} found<br><b>${amount(value[1])}</b> saved`,
    },
    series: [
      {
        type: "line",
        symbol: "none",
        silent: true,
        color: colours.muted,
        lineStyle: { width: 1 },
        data: [at(0), at(1)],
        markLine: {
          silent: true,
          symbol: "none",
          animation: false,
          lineStyle: { color: colours.ink, type: "dashed", width: 1 },
          label: { color: colours.muted, formatter: "{b}", position: "insideEndTop" },
          data: [
            { yAxis: 0, name: "No saving" },
            ...(needed === null ? [] : [{ xAxis: needed, name: "", label: { show: false } }]),
          ],
        },
      },
      {
        type: "line",
        symbol: "none",
        silent: true,
        color: colours.ink,
        lineStyle: { width: 5 },
        data: [at(recall.low), at(recall.high)],
      },
      {
        name: "Model, on later production",
        type: "scatter",
        symbolSize: 13,
        color: colours.ink,
        itemStyle: { borderColor: colours.surface, borderWidth: 2, opacity: 1 },
        data: [at(recall.value)],
      },
      {
        name: "Picking at random",
        type: "scatter",
        symbol: "diamond",
        symbolSize: 15,
        color: colours.surface,
        itemStyle: { borderColor: colours.ink, borderWidth: 2, opacity: 1 },
        data: [at(assumptions.inspected_share)],
      },
    ],
  });
}
