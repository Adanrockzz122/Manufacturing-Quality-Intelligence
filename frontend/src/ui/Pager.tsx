import type { ReactNode } from "react";

import { Button } from "./Button";

interface Props {
  label: string;
  page: number;
  pages: number;
  onPage: (page: number) => void;
  /** How many there are in all. */
  children: ReactNode;
}

export function Pager({ label, page, pages, onPage, children }: Props) {
  return (
    <nav aria-label={label} className="mt-4 flex items-center gap-3 text-sm print:hidden">
      <Button
        look="quiet"
        disabled={page <= 1}
        onClick={() => {
          onPage(page - 1);
        }}
      >
        Previous
      </Button>
      <Button
        disabled={page >= pages}
        onClick={() => {
          onPage(page + 1);
        }}
      >
        Next
      </Button>
      <p role="status" className="text-muted">
        Page {page} of {pages}, {children}
      </p>
    </nav>
  );
}
