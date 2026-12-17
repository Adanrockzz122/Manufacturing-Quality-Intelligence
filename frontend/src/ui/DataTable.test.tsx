import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as draw, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactElement } from "react";
import { expect, it } from "vitest";

import { columnsFor, DataTable, type Sort } from "./DataTable";

const render = (element: ReactElement) =>
  draw(<QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>);

interface Row {
  signal: string;
  shift: number;
}
const column = columnsFor<Row>();
const COLUMNS = [
  column.accessor("signal", { header: "Signal" }),
  column.accessor("shift", { header: "Shift" }),
];
const ROWS: Row[] = [
  { signal: "S002", shift: 0.9 },
  { signal: "S010", shift: 0.1 },
  { signal: "S001", shift: 10 },
];

function Example({ rows = ROWS }: { rows?: Row[] }) {
  const [sort, setSort] = useState<Sort>({ column: "shift", descending: true });
  return (
    <DataTable
      caption="Signals"
      columns={COLUMNS}
      rows={rows}
      rowId={(row) => row.signal}
      numeric={new Set(["shift"])}
      sort={sort}
      onSort={setSort}
      selected="S010"
      empty={<p>Nothing here</p>}
    />
  );
}

const firstCells = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent);

it("sorts numbers as numbers and tells assistive technology the order", async () => {
  render(<Example />);
  expect(firstCells()).toEqual(["S001", "S002", "S010"]);
  const header = screen.getByRole("columnheader", { name: "Shift" });
  expect(header).toHaveAttribute("aria-sort", "descending");
  await userEvent.click(within(header).getByRole("button"));
  expect(header).toHaveAttribute("aria-sort", "ascending");
  expect(firstCells()).toEqual(["S010", "S002", "S001"]);
});

it("marks the selected row", () => {
  render(<Example />);
  expect(screen.getByRole("row", { current: true })).toHaveTextContent("S010");
});

it("explains itself when empty", () => {
  render(<Example rows={[]} />);
  expect(screen.getByText("Nothing here")).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});

it("draws long tables in part, sorted as a whole, and shows the rest on request", async () => {
  const many = Array.from({ length: 120 }, (_, n) => ({ signal: `S${n + 100}`, shift: n }));
  render(<Example rows={many} />);
  expect(firstCells()).toHaveLength(50);
  expect(firstCells()[0]).toBe("S219");
  await userEvent.click(screen.getByRole("button", { name: "Show all 120 rows" }));
  expect(firstCells()).toHaveLength(120);
  expect(screen.queryByRole("button", { name: /Show all/ })).not.toBeInTheDocument();
});
