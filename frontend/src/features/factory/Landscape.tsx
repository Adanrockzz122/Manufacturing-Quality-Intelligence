import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";

import type { Landscape as Surface } from "../../api/client";
import { eventsOptions, processLandscapeOptions } from "../../api/client/@tanstack/react-query.gen";
import { readTokens, useAppearance } from "../../app/theme";
import { count, day, fixed } from "../../lib/format";
import { levelOf, type Steps } from "../../strip/layout";
import { Button } from "../../ui/Button";
import { SwitchField } from "../../ui/filters";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";

const SHIFTS = ["shift-0", "shift-1", "shift-2", "shift-3", "shift-4"] as const;
/** Spreads from usual at which the colour steps up. */
const STEPS: Steps = [0.5, 1, 2, 3];
const ROW = 1.5;
const BINS = 120;

export function Landscape() {
  const [span, setSpan] = useState<[number, number] | null>(null);
  const [twin, setTwin] = useState(false);
  const [cursor, setCursor] = useState<[number, number]>([0, 0]);
  const query = useQuery({
    ...processLandscapeOptions({
      query: { start: span?.[0] ?? 0, end: span?.[1], bins: BINS },
    }),
    placeholderData: keepPreviousData,
  });
  const events = useQuery(eventsOptions());
  return (
    <>
      <PageHeader title="Process landscape">
        Every varying signal against every stretch of parts, on one surface. Darker means further
        from that signal&apos;s usual reading. Signals sit family by family, so that those which
        move together sit together.
      </PageHeader>
      <Section title="The record">
        <Result query={query} what="the landscape" height={[820, 900]}>
          {(surface) => {
            const total = span ? span[1] - span[0] : (query.data?.end ?? 0);
            const zoom = (factor: number) => {
              const bin = surface.parts.length ? cursor[0] / (surface.cells[0]?.length ?? 1) : 0.5;
              const width = Math.max(40, Math.round(total * factor));
              const middle = surface.start + Math.round(bin * (surface.end - surface.start));
              const start = Math.max(0, Math.min(middle - Math.round(width / 2), surface.end));
              setSpan([start, start + width]);
              setCursor([Math.floor(BINS / 2), cursor[1]]);
            };
            const marks = (events.data?.events ?? []).map((e) =>
              surface.parts.findLastIndex((p) => p <= e.part),
            );
            return (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <Button
                    onClick={() => {
                      zoom(0.5);
                    }}
                    disabled={total <= 40}
                  >
                    Zoom in on the cursor
                  </Button>
                  <Button
                    onClick={() => {
                      zoom(2);
                    }}
                    disabled={span === null}
                  >
                    Zoom out
                  </Button>
                  <Button
                    onClick={() => {
                      setSpan(null);
                    }}
                    disabled={span === null}
                  >
                    Whole record
                  </Button>
                  <span className="text-sm text-muted">
                    Parts {count(surface.start + 1)} to {count(surface.end)},{" "}
                    {count(surface.cells[0]?.length ?? 0)} stretches
                  </span>
                </div>
                <Picture
                  surface={surface}
                  label="Landscape of the record"
                  cursor={cursor}
                  onCursor={setCursor}
                  marks={marks.filter((m) => m >= 0)}
                />
                <p className="mt-2 text-xs text-muted">
                  Marks above the surface: dates on which more families changed than chance would.
                  Arrow keys move the cursor; Page Up and Page Down jump ten signals.
                </p>
              </>
            );
          }}
        </Result>
      </Section>
      <Section title="The same picture, shuffled">
        <SwitchField label="Show it" value={twin} onChange={setTwin} />
        <p className="mt-2 max-w-prose text-sm text-muted">
          The same number of parts, drawn from anywhere in the record and put in random order.
          Stripes and patches appear here too. A pattern in the record is worth a look only if it is
          clearer than anything here.
        </p>
        {twin && <Shuffled count={(query.data?.end ?? 0) - (query.data?.start ?? 0)} />}
      </Section>
    </>
  );
}

function Shuffled({ count: parts }: { count: number }) {
  const [cursor, setCursor] = useState<[number, number]>([0, 0]);
  const query = useQuery(
    processLandscapeOptions({
      query: { start: 0, end: Math.max(10, parts), bins: BINS, shuffled: true },
    }),
  );
  return (
    <div className="mt-4">
      <Result query={query} what="the shuffled landscape" height={760}>
        {(surface) => (
          <Picture
            surface={surface}
            label="Landscape of shuffled parts"
            cursor={cursor}
            onCursor={setCursor}
            marks={[]}
          />
        )}
      </Result>
    </div>
  );
}

function Picture({
  surface,
  label,
  cursor,
  onCursor,
  marks,
}: {
  surface: Surface;
  label: string;
  cursor: [number, number];
  onCursor: (next: [number, number]) => void;
  marks: number[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const appearance = useAppearance();
  const rows = surface.cells.length;
  const columns = surface.cells[0]?.length ?? 0;
  const height = Math.ceil(rows * ROW);
  const pitch = width / Math.max(1, columns);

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
    context.clearRect(0, 0, element.width, element.height);
    surface.cells.forEach((values, r) => {
      const top = Math.round(r * ROW * scale);
      const bottom = Math.max(top + 1, Math.round((r + 1) * ROW * scale));
      values.forEach((value, c) => {
        if (value === null) {
          context.fillStyle = colours.line;
        } else {
          const level = levelOf(value, STEPS);
          if (level === 0) return;
          context.fillStyle = colours[SHIFTS[level]];
        }
        const left = Math.round(c * pitch * scale);
        const right = Math.max(left + 1, Math.round((c + 1) * pitch * scale));
        context.fillRect(left, top, right - left, bottom - top);
      });
    });
  }, [surface, width, height, pitch, appearance]);

  const [c, r] = cursor;
  const value = surface.cells[r]?.[c];
  const said = `${surface.signals[r] ?? ""}, ${
    surface.parts.length
      ? `from part ${surface.parts[c] ?? ""}, ${day(surface.dates[c] ?? "")}`
      : `shuffled stretch ${c + 1}`
  }: ${
    value === null || value === undefined
      ? "no reading"
      : `${fixed(Math.abs(value), 1)} spreads ${value >= 0 ? "above" : "below"} usual`
  }`;
  const clamp = (v: number, most: number) => Math.min(most, Math.max(0, v));
  return (
    <div>
      <p className="mb-2 min-h-6 text-sm" aria-hidden="true">
        {said}
      </p>
      <div className="relative h-3" aria-hidden="true">
        {marks.map((m) => (
          <span
            key={m}
            className="absolute top-0 h-3 w-0.5 bg-ink"
            style={{ left: (m + 0.5) * pitch }}
          />
        ))}
      </div>
      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={Math.max(1, rows * columns)}
        aria-valuenow={r * columns + c + 1}
        aria-valuetext={said}
        className="relative w-full cursor-crosshair border-y border-line"
        style={{ height }}
        onKeyDown={(event) => {
          const step = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
            PageUp: [0, -10],
            PageDown: [0, 10],
          }[event.key];
          if (!step) return;
          event.preventDefault();
          onCursor([clamp(c + (step[0] ?? 0), columns - 1), clamp(r + (step[1] ?? 0), rows - 1)]);
        }}
        onClick={(event) => {
          const area = event.currentTarget.getBoundingClientRect();
          onCursor([
            clamp(Math.floor((event.clientX - area.left) / pitch), columns - 1),
            clamp(Math.floor((event.clientY - area.top) / ROW), rows - 1),
          ]);
        }}
      >
        <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />
        <span
          className="pointer-events-none absolute outline-2 outline-accent"
          style={{ left: c * pitch, top: r * ROW - 2, width: Math.max(2, pitch), height: ROW + 4 }}
        />
      </div>
    </div>
  );
}
