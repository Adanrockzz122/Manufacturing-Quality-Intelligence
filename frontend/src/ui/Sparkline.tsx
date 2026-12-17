const WIDTH = 96;
const HEIGHT = 20;
const EDGE = 2;

/** The shape of a short series, without a scale. The numbers are on the signal's own page. */
export function Sparkline({ values }: { values: readonly (number | null)[] | undefined }) {
  const known = values?.filter((v) => v !== null) ?? [];
  if (!values || known.length < 2) return null;
  const low = Math.min(...known);
  const size = Math.max(...known) - low;
  const points = values.flatMap((value, index) =>
    value === null
      ? []
      : [
          [
            EDGE + (index / (values.length - 1)) * (WIDTH - 2 * EDGE),
            size === 0 ? HEIGHT / 2 : HEIGHT - EDGE - ((value - low) / size) * (HEIGHT - 2 * EDGE),
          ] as const,
        ],
  );
  const [x, y] = points.at(-1) ?? [0, 0];
  return (
    <svg width={WIDTH} height={HEIGHT} aria-hidden="true" className="inline-block">
      <polyline
        points={points.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}
        fill="none"
        stroke="var(--muted)"
        strokeWidth="1.5"
      />
      <circle cx={x} cy={y} r="2" fill="var(--ink)" />
    </svg>
  );
}
