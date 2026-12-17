import type { Record as Saved } from "../../api/client";

/** What a record is about is stored as "signal:S060". These turn it into words and an address. */
const split = (about: string) => {
  const [kind = "", name = ""] = about.split(":");
  return { kind, name };
};

export function nameOf(about: string): string {
  const { kind, name } = split(about);
  if (kind === "signal") return name;
  if (kind === "period") return `period ${Number(name) + 1}`;
  return `${kind} ${name}`;
}

export function addressOf(about: string): string {
  const { kind, name } = split(about);
  if (kind === "signal") return `/signals?signal=${name}#signal`;
  if (kind === "part") return `/parts/${name}`;
  if (kind === "period") return `/overview?period=${Number(name) + 1}`;
  return `/changes/${name}`;
}

const format = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export const whenOf = (row: Pick<Saved, "updated_at" | "by">) =>
  `${format.format(new Date(row.updated_at))}${row.by ? `, by ${row.by}` : ""}`;

/** Only addresses inside the product are accepted, so that evidence can be opened again. */
export function insideAddress(text: string, origin = window.location.origin): string | undefined {
  try {
    const url = new URL(text.trim(), origin);
    return url.origin === origin && url.pathname !== "/"
      ? url.pathname + url.search + url.hash
      : undefined;
  } catch {
    return undefined;
  }
}
