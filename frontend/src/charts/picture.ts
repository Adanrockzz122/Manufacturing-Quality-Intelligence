import type { EChartsType } from "echarts/core";

const SCALE = 2;
const LINE = 15;

/** The chart as it is on screen, with its title above and its source below. */
export async function picture(
  chart: EChartsType,
  title: string,
  footer: readonly string[],
  colours: { surface: string; ink: string; muted: string },
): Promise<Blob> {
  const width = chart.getWidth();
  const height = chart.getHeight();
  const drawing = new Image();
  drawing.src = chart.getDataURL({ pixelRatio: SCALE, backgroundColor: colours.surface });
  await drawing.decode();

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  const small = '11px "IBM Plex Sans", sans-serif';
  context.font = small;
  const lines = footer.flatMap((text) =>
    wrap(text, width - 24, (t) => context.measureText(t).width),
  );
  canvas.width = width * SCALE;
  canvas.height = (height + 44 + lines.length * LINE + 12) * SCALE;
  context.scale(SCALE, SCALE);
  context.fillStyle = colours.surface;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = colours.ink;
  context.font = '600 14px "IBM Plex Sans", sans-serif';
  context.fillText(title, 12, 26);
  context.drawImage(drawing, 0, 36, width, height);
  context.fillStyle = colours.muted;
  context.font = small;
  lines.forEach((line, index) => {
    context.fillText(line, 12, height + 52 + index * LINE);
  });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("no picture"));
    }, "image/png");
  });
}

export function wrap(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}
