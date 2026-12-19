import { useRef, type ReactNode } from "react";

import { SaveMenu } from "./SaveMenu";
import { ScrollBox } from "./ScrollBox";

interface Props {
  head: string[];
  rows: ReactNode[][];
  /** Names the table for anyone who cannot see what stands around it. */
  label?: string;
  /** Names the table and offers it as a download. */
  save?: { title: string; summary: string };
}

const NUMBER = /^[+−±-]?[\d,]+(\.\d+)?%?$/;

/** Columns of plain numbers line up on the right, so that sizes can be compared by eye. */
const numericColumns = (head: string[], rows: ReactNode[][]) =>
  head.map((_, column) => {
    const cells = rows.map((row) => row[column]).filter((cell) => cell !== "");
    // The first column names the row, even where the name is a number.
    return (
      column > 0 &&
      cells.length > 0 &&
      cells.every((cell) => typeof cell === "string" && NUMBER.test(cell))
    );
  });

export function SimpleTable({ head, rows, label, save }: Props) {
  const table = useRef<HTMLTableElement>(null);
  const numeric = numericColumns(head, rows);
  const side = (column: number) =>
    `${numeric[column] ? "text-right" : "text-left"} ${column === head.length - 1 ? "" : "pr-6"}`;
  const content = (
    <ScrollBox label={save?.title ?? label}>
      <table ref={table} className="w-full text-sm tabular-nums">
        {head.some(Boolean) && (
          <thead>
            <tr>
              {head.map((name, column) => (
                <th
                  key={`${name}-${column}`}
                  scope="col"
                  className={`border-b border-line py-1.5 align-bottom font-medium ${side(column)}`}
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={index}
              className="border-b border-line transition-colors duration-100 last:border-0 hover:bg-surface"
            >
              {row.map((cell, column) => (
                <td key={column} className={`py-1.5 whitespace-nowrap ${side(column)}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollBox>
  );
  if (!save) return content;
  return (
    <div>
      {content}
      <div className="mt-1 flex justify-end">
        <SaveMenu title={save.title} summary={save.summary} table={() => table.current} />
      </div>
    </div>
  );
}
