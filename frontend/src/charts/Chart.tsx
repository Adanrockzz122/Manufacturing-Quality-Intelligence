import { BarChart, CustomChart, HeatmapChart, LineChart, ScatterChart } from "echarts/charts";
import {
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent,
} from "echarts/components";
import {
  connect,
  init,
  use as register,
  type ECElementEvent,
  type EChartsCoreOption,
} from "echarts/core";
import { CanvasRenderer, SVGRenderer } from "echarts/renderers";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

import { readTokens, useAppearance, type Token } from "../app/theme";
import { count } from "../lib/format";
import { Button } from "../ui/Button";
import { ChartIcon, TableIcon } from "../ui/icons";
import { SaveMenu } from "../ui/SaveMenu";
import { picture } from "./picture";

register([
  BarChart,
  CustomChart,
  HeatmapChart,
  LineChart,
  ScatterChart,
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent,
  CanvasRenderer,
  SVGRenderer,
]);

const TOKENS = [
  "surface",
  "ink",
  "muted",
  "line",
  "accent",
  "shift-0",
  "shift-1",
  "shift-2",
  "shift-3",
  "shift-4",
] as const;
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
  /** Makes columns clickable. Always offer the same choice as a control, for keyboards. */
  onPick?: (index: number) => void;
  /** For charts with hundreds of marks, which are slow to show as separate elements. */
  dense?: boolean;
  /** A click on one mark, with the values it was drawn from. Offer the same for keyboards. */
  onMark?: (value: readonly number[]) => void;
  /** Charts with the same name share one pointer. */
  together?: string;
}

export function Chart({
  title,
  summary,
  height,
  option,
  table,
  onPick,
  onMark,
  together,
  dense = false,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drawn = useRef<ReturnType<typeof init>>(null);
  const [asTable, setAsTable] = useState(false);
  const [saving, setSaving] = useState(false);
  const numbers = useRef<HTMLDivElement>(null);
  const appearance = useAppearance();

  const pick = useEffectEvent((index: number) => onPick?.(index));
  const pickable = onPick !== undefined;
  const mark = useEffectEvent((event: ECElementEvent) => {
    if (Array.isArray(event.value)) onMark?.(event.value.map(Number));
  });
  const markable = onMark !== undefined;

  useEffect(() => {
    if (asTable || !box.current) return;
    const element = box.current;
    const chart = init(element, themeFrom(readTokens(TOKENS)), {
      renderer: dense ? "canvas" : "svg",
    });
    drawn.current = chart;
    if (pickable) {
      // The whole column counts as the mark, not just the thin line inside it.
      chart.getZr().on("click", ({ offsetX, offsetY }) => {
        if (!chart.containPixel("grid", [offsetX, offsetY])) return;
        pick(Math.round(chart.convertFromPixel({ xAxisIndex: 0 }, offsetX)));
      });
    }
    if (markable) {
      chart.on("click", (event) => {
        mark(event);
      });
    }
    if (together) {
      chart.group = together;
      connect(together);
    }
    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
      drawn.current = null;
    };
  }, [appearance, asTable, pickable, markable, together, dense]);

  // Separate from the set-up above, so that a new selection updates the chart in place.
  useEffect(() => {
    drawn.current?.setOption(option(readTokens(TOKENS)), { replaceMerge: ["series"] });
  }, [option, appearance, asTable]);

  return (
    <figure>
      <div className="mb-1 flex items-center justify-between gap-4">
        <figcaption className="font-medium">{title}</figcaption>
        <div className="-mr-3 flex shrink-0 items-center print:hidden">
          <SaveMenu
            title={title}
            summary={summary}
            onOpenChange={setSaving}
            table={() => numbers.current?.querySelector("table") ?? null}
            image={
              asTable
                ? undefined
                : (footer) =>
                    drawn.current
                      ? picture(drawn.current, title, footer, readTokens(TOKENS))
                      : Promise.reject(new Error("no chart"))
            }
          />
          <Button
            look="plain"
            onClick={() => {
              setAsTable(!asTable);
            }}
          >
            {asTable ? <ChartIcon /> : <TableIcon />}
            {asTable ? "Show chart" : "Show table"}
          </Button>
        </div>
      </div>
      {/* The download reads the same table that the button shows. */}
      {saving && !asTable && (
        <div ref={numbers} hidden>
          {table}
        </div>
      )}
      {/* Separate keys: otherwise React reuses one element, and the chart's clean-up empties the table. */}
      {asTable ? (
        <div
          key="table"
          ref={numbers}
          className="animate-arrive overflow-auto"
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
          className={pickable ? "cursor-pointer" : ""}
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
    timeAxis: { ...axis, splitLine: { show: false } },
    valueAxis: {
      ...axis,
      axisLine: { show: false },
      axisLabel: { ...axis.axisLabel, formatter: (value: number) => count(value) },
    },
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
