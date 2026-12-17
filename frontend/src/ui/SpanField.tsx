import { Slider } from "radix-ui";
import { useId, useState } from "react";

import { count } from "../lib/format";

interface Props {
  label: string;
  value: [number, number];
  /** Called once the handles are let go, because each change asks for a new result. */
  onChange: (value: [number, number]) => void;
  min: number;
  max: number;
  /** The shortest stretch that can be chosen. */
  least: number;
}

/** A stretch of parts, with a handle for each end. */
export function SpanField({ label, value, onChange, min, max, least }: Props) {
  const id = useId();
  const [moving, setMoving] = useState<[number, number] | null>(null);
  const [low, high] = moving ?? value;
  const pair = (next: number[]): [number, number] => [next[0] ?? min, next[1] ?? max];
  return (
    <div className="w-80 max-w-full">
      <div className="mb-1 flex justify-between text-xs">
        <span id={id} className="text-muted">
          {label}
        </span>
        <span className="font-medium tabular-nums">
          {count(low)} to {count(high)}
        </span>
      </div>
      <Slider.Root
        value={[low, high]}
        min={min}
        max={max}
        step={1}
        minStepsBetweenThumbs={least - 1}
        onValueChange={(next) => {
          setMoving(pair(next));
        }}
        onValueCommit={(next) => {
          setMoving(null);
          onChange(pair(next));
        }}
        className="relative flex h-8 touch-none items-center"
      >
        <Slider.Track className="relative h-1 grow rounded-full bg-line">
          <Slider.Range className="absolute h-full rounded-full bg-accent" />
        </Slider.Track>
        {["from", "to"].map((end) => (
          <Slider.Thumb
            key={end}
            aria-label={`${label}, ${end}`}
            className="block size-4 rounded-full border-2 border-accent bg-surface"
          />
        ))}
      </Slider.Root>
    </div>
  );
}
