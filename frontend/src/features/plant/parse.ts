/** Reads what people paste into the plant tools, and says which line or word could not be used. */

/** Numbers separated by spaces, commas, semicolons or new lines. */
const words = (text: string) => text.split(/[\s,;]+/).filter(Boolean);
export const numbers = (text: string) => words(text).map(Number);

const quoted = (text: string) => `“${text.length > 24 ? `${text.slice(0, 24)}…` : text}”`;
const notNumber = (text: string) => words(text).find((word) => !Number.isFinite(Number(word)));

export function numbersProblem(text: string): string | undefined {
  const bad = notNumber(text);
  return bad && `${quoted(bad)} is not a number. Use digits, such as 10.2 or -3.`;
}

export interface Factor {
  name: string;
  low: number;
  high: number;
}

const FACTOR = /^\s*(.+?)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*$/;

/** Every line must be readable. Lines that are not are left out, and the first is explained. */
export function readFactors(text: string): { factors: Factor[]; problem: string | undefined } {
  const factors: Factor[] = [];
  let problem: string | undefined;
  for (const [index, line] of text.split("\n").entries()) {
    if (!line.trim()) continue;
    const [, name, lowest, highest] = FACTOR.exec(line) ?? [];
    const low = Number(lowest);
    const high = Number(highest);
    if (!name || !Number.isFinite(low) || !Number.isFinite(high)) {
      problem ??= `Line ${index + 1} needs a name and two numbers, such as Temperature 180 220.`;
      continue;
    }
    if (low >= high) problem ??= `Line ${index + 1}: the low setting must be below the high one.`;
    if (factors.some((f) => f.name === name))
      problem ??= `Line ${index + 1} repeats ${quoted(name)}. Give each factor its own name.`;
    factors.push({ name, low, high });
  }
  return { factors, problem };
}

/** The least a study needs to tell parts apart. */
export const MIN_GAUGE_PARTS = 5;

/** One part on each line, people separated by |, and repeats by spaces. */
export function readGauge(text: string): { readings: number[][][]; problem: string | undefined } {
  const readings: number[][][] = [];
  let problem: string | undefined;
  for (const [index, line] of text.split("\n").entries()) {
    if (!line.trim()) continue;
    const bad = notNumber(line.replaceAll("|", " "));
    if (bad) problem ??= `Line ${index + 1}: ${quoted(bad)} is not a number.`;
    const people = line.split("|").map(numbers);
    const first = readings[0] ?? people;
    const repeats = first[0]?.length ?? 0;
    if (people.length !== first.length)
      problem ??= `Line ${index + 1} does not have ${first.length} people, as the first line does.`;
    else if (people.some((person) => person.length !== repeats))
      problem ??= `Line ${index + 1}: every person needs ${repeats} readings, like the first.`;
    readings.push(people);
  }
  return { readings, problem };
}
