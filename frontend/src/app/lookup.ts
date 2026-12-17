import { matchSignals } from "../features/search";
import { GROUPS } from "./screens";

export interface Found {
  key: string;
  title: string;
  /** What it is, in a word. */
  kind: string;
  address: string;
}

const SCREENS: Found[] = [
  ...GROUPS.flatMap((group) => [...group.screens]),
  { path: "/glossary", name: "Glossary" },
  { path: "/reference", name: "API reference" },
].map(({ path, name }) => ({ key: path, title: name, kind: "screen", address: path }));

/** Screens, periods, parts and signals that the text could mean, most likely first. */
export function lookUp(text: string, saved: readonly Found[] = []): Found[] {
  const wanted = text.trim().toLowerCase();
  if (wanted === "") return [];
  const period = /^p(?:eriod)?\s*(\d{1,2})$/.exec(wanted)?.[1];
  const part = /^(?:part\s*)?(\d{1,9})$/.exec(wanted)?.[1];
  const named = (items: readonly Found[]) =>
    items
      .filter((item) => item.title.toLowerCase().includes(wanted))
      .toSorted(
        (a, b) =>
          Number(b.title.toLowerCase().startsWith(wanted)) -
          Number(a.title.toLowerCase().startsWith(wanted)),
      );
  const signals = matchSignals(text).map((name) => ({
    key: name,
    title: name,
    kind: "signal",
    address: `/signals?signal=${name}#signal`,
  }));
  return [
    ...(period
      ? [
          {
            key: `period ${period}`,
            title: `Period ${period}`,
            kind: "period",
            address: `/overview?period=${period}`,
          },
        ]
      : []),
    ...named(SCREENS),
    ...named(saved),
    // Three digits or fewer are more likely a signal, so that comes before the part.
    ...(part && part.length > 3 ? [] : signals),
    ...(part && Number(part) > 0
      ? [
          {
            key: `part ${part}`,
            title: `Part ${Number(part)}`,
            kind: "part",
            address: `/parts/${Number(part)}`,
          },
        ]
      : []),
  ];
}
