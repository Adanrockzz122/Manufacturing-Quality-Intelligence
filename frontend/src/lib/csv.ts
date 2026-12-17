/** Spreadsheets run text that starts like a formula, so such text gets a quote in front. Plain
 * numbers, including negative ones, are left alone. */
type Cell = string | number | boolean | null | undefined;

export function csvCell(value: Cell): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?[\d.,]+%?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Comment lines first, so that the numbers are never passed on without their source. */
export function toCsv(notes: readonly string[], rows: readonly (readonly Cell[])[]): string {
  const comments = notes.map((note) => `# ${note.replaceAll(/\s+/g, " ")}`);
  return [...comments, ...rows.map((row) => row.map(csvCell).join(","))].join("\n") + "\n";
}

/** The cells of a table as they are on screen. */
export function readTable(table: HTMLTableElement): string[][] {
  return [...table.rows].map((row) =>
    [...row.cells].map((cell) => cell.textContent.replaceAll("−", "-").trim()),
  );
}

export function save(name: string, content: Blob | string) {
  const blob =
    typeof content === "string" ? new Blob([content], { type: "text/csv;charset=utf-8" }) : content;
  const address = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  // The browser reads the file after the click, so it must not disappear at once.
  setTimeout(() => {
    URL.revokeObjectURL(address);
  }, 10_000);
}

export const fileName = (title: string, ending: string) =>
  `${title
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "")}.${ending}`;
