import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { useRef, useState, type ReactNode } from "react";

import { count } from "../lib/format";
import { Button } from "./Button";
import { SaveMenu } from "./SaveMenu";
import { SortDown, SortUp } from "./icons";

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
});

export function columnsFor<T extends RowData>() {
  return createColumnHelper<typeof features, T>();
}

/** Far more than fit on screen. Drawing hundreds made every change on the page slow. */
const FIRST_ROWS = 50;

export interface Sort {
  column: string;
  descending: boolean;
}

interface Props<T extends RowData> {
  caption: string;
  /** Keep columns and rows stable between renders: new arrays rebuild the table. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each column has its own value type
  columns: ColumnDef<typeof features, T, any>[];
  rows: readonly T[];
  rowId: (row: T) => string;
  /** Columns holding numbers, which line up on the right. */
  numeric: ReadonlySet<string>;
  sort: Sort;
  onSort: (sort: Sort) => void;
  compact?: boolean;
  selected?: string;
  /** Shown in place of the rows when there are none. */
  empty: ReactNode;
}

export function DataTable<T extends RowData>({
  caption,
  columns,
  rows,
  rowId,
  numeric,
  sort,
  onSort,
  compact = false,
  selected,
  empty,
}: Props<T>) {
  const sorting: SortingState = [{ id: sort.column, desc: sort.descending }];
  const table = useTable({
    features,
    columns,
    data: rows,
    getRowId: rowId,
    enableSortingRemoval: false,
    enableMultiSort: false,
    state: { sorting },
    onSortingChange: (update) => {
      const [next] = typeof update === "function" ? update(sorting) : update;
      if (next) onSort({ column: next.id, descending: next.desc });
    },
  });
  const [every, setEvery] = useState(false);
  const [saving, setSaving] = useState(false);
  const element = useRef<HTMLTableElement>(null);
  const sorted = table.getRowModel().rows;
  const shown = every || saving ? sorted : sorted.slice(0, FIRST_ROWS);
  const cell = `px-3 ${compact ? "h-7" : "h-9"}`;

  if (rows.length === 0) return empty;
  return (
    <div>
      {/* Focusable, so that a keyboard can scroll a table wider than its space. */}
      <div
        className="max-h-120 overflow-auto border-y border-line"
        tabIndex={0}
        role="region"
        aria-label={caption}
      >
        <table ref={element} className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10 bg-bg">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const direction = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        direction ? (direction === "desc" ? "descending" : "ascending") : undefined
                      }
                      className={`border-b border-line text-left font-medium whitespace-nowrap ${cell}`}
                    >
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={`flex h-full w-full items-center gap-1 transition-colors duration-150 ${numeric.has(header.column.id) ? "flex-row-reverse" : ""} ${direction ? "" : "text-muted hover:text-ink"}`}
                      >
                        <table.FlexRender header={header} />
                        <span className={direction ? "" : "invisible"}>
                          {direction === "desc" ? <SortDown /> : <SortUp />}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr
                key={row.id}
                aria-current={row.id === selected ? "true" : undefined}
                className="border-b border-line transition-colors duration-100 last:border-0 hover:bg-surface aria-[current=true]:bg-accent-soft aria-[current=true]:shadow-[inset_3px_0_var(--accent)]"
              >
                {row.getAllCells().map((item) => (
                  <td
                    key={item.id}
                    className={`whitespace-nowrap ${cell} ${numeric.has(item.column.id) ? "text-right tabular-nums" : ""}`}
                  >
                    <table.FlexRender cell={item} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length < sorted.length && (
          <div className="px-3 py-2">
            <Button
              onClick={() => {
                setEvery(true);
              }}
            >
              Show all {count(sorted.length)} rows
            </Button>
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-end">
        <SaveMenu
          title={caption}
          summary={`${count(rows.length)} rows`}
          // Every row is drawn while the menu is open, because the file holds what the table holds.
          onOpenChange={setSaving}
          table={() => element.current}
        />
      </div>
    </div>
  );
}
