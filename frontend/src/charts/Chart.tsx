import { BarChart, CustomChart, LineChart, ScatterChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { init, use as register, type EChartsCoreOption } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { readTokens, useAppearance, type Token } from "../app/theme";
import { Button } from "../ui/Button";

register([
  BarChart,
  CustomChart,
  LineChart,
  ScatterChart,
  GridComponent,
  MarkLineComponent,
  TooltipComponent,
  SVGRenderer,
]);

const TOKENS = ["surface", "ink", "muted", "line", "accent", "shift-3"] as const;
export type Colours = Record<(typeof TOKENS)[number] & Token, string>;

interface Props {
  title: string;
  /** What the chart shows, in one sentence, for anyone who cannot see it. */
  summary: string;
  height: number;
  /** Define this outside the component, or memoise it: the chart redraws when it changes. */
  option: (colours: Colours) => EChartsCoreOption;
  /** The same numbers, for anyone who would rather read them. */
  table: ReactNode;
}

export function Chart({ title, summary, height, option, table }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [asTable, setAsTable] = useState(false);
  const appearance = useAppearance();

  useEffect(() => {
    if (asTable || !box.current) return;
    const colours = readTokens(TOKENS);
    const chart = init(box.current, themeFrom(colours), { renderer: "svg" });
    chart.setOption(option(colours));
    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(box.current);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [option, appearance, asTable]);

  return (
    <figure>
      <div className="mb-2 flex items-start justify-between gap-4">
        <figcaption className="font-medium">{title}</figcaption>
        <Button
          onClick={() => {
            setAsTable(!asTable);
          }}
        >
          {asTable ? "Show chart" : "Show table"}
        </Button>
      </div>
      {/* Separate keys: otherwise React reuses one element, and the chart's clean-up empties the table. */}
      {asTable ? (
        <div
          key="table"
          className="overflow-auto"
          style={{ height }}
          tabIndex={0}
          role="region"
          aria-label={title}
        >
          {table}
        </div>
      ) : (
        <div
          key="chart"
          ref={box}
          role="img"
          aria-label={`${title}. ${summary}`}
          style={{ height }}
        />
      )}
    </figure>
  );
}

/** One theme for every chart, made from the design tokens. */
function themeFrom(colours: Colours) {
  const axis = {
    axisLine: { lineStyle: { color: colours.line } },
    axisTick: { show: false },
    axisLabel: { color: colours.muted, fontSize: 12 },
    splitLine: { lineStyle: { color: colours.line } },
  };
  return {
    textStyle: { fontFamily: "IBM Plex Sans, system-ui, sans-serif", color: colours.ink },
    categoryAxis: { ...axis, splitLine: { show: false } },
    valueAxis: { ...axis, axisLine: { show: false } },
    tooltip: {
      backgroundColor: colours.surface,
      borderColor: colours.muted,
      borderWidth: 1,
      padding: [8, 12],
      textStyle: { color: colours.ink, fontSize: 13 },
      axisPointer: { lineStyle: { color: colours.muted } },
    },
  };
}

/** Motion only where the reader has not asked for less. */
export const animate = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
