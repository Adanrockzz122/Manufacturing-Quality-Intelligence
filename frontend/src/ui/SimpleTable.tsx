import { useRef, type ReactNode } from "react";

import { SaveMenu } from "./SaveMenu";

interface Props {
  head: string[];
  rows: ReactNode[][];
  /** Names the table and offers it as a download. */
  save?: { title: string; summary: string };
}

export function SimpleTable({ head, rows, save }: Props) {
  const table = useRef<HTMLTableElement>(null);
  const content = (
    <table ref={table} className="w-full text-sm tabular-nums">
      <thead>
        <tr>
          {head.map((label) => (
            <th
              key={label}
              scope="col"
              className="border-b border-line py-1.5 pr-4 text-left font-medium"
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} className="border-b border-line last:border-0">
            {row.map((cell, position) => (
              <td key={head[position]} className="py-1.5 pr-4 whitespace-nowrap">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
  if (!save) return content;
  return (
    <div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={save.title}>
        {content}
      </div>
      <div className="mt-2 flex justify-end">
        <SaveMenu title={save.title} summary={save.summary} table={() => table.current} />
      </div>
    </div>
  );
}
