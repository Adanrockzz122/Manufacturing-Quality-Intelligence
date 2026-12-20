import type { ReactNode } from "react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const ChevronDown = () => (
  <Icon>
    <path d="m4 6 4 4 4-4" />
  </Icon>
);
export const Check = () => (
  <Icon>
    <path d="m3 8.5 3.5 3.5L13 4.5" />
  </Icon>
);
export const Close = () => (
  <Icon>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Icon>
);
export const Menu = () => (
  <Icon>
    <path d="M2 4h12M2 8h12M2 12h12" />
  </Icon>
);
export const SearchIcon = () => (
  <Icon>
    <circle cx="7" cy="7" r="4" />
    <path d="m10 10 4 4" />
  </Icon>
);
export const SortUp = () => (
  <Icon>
    <path d="M8 13V4M5 7l3-3 3 3" />
  </Icon>
);
export const SortDown = () => (
  <Icon>
    <path d="M8 3v9M5 9l3 3 3-3" />
  </Icon>
);
export const ChevronLeft = () => (
  <Icon>
    <path d="m10 4-4 4 4 4" />
  </Icon>
);
export const Alert = () => (
  <Icon>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 4.8v4M8 10.4v1" />
  </Icon>
);
export const TableIcon = () => (
  <Icon>
    <path d="M2.5 3.5h11v9h-11zM2.5 6.5h11M6.5 6.5v6" />
  </Icon>
);
export const ChartIcon = () => (
  <Icon>
    <path d="M2.5 2.5v11h11M5 10.5l2.5-3 2 1.5 3.5-4.5" />
  </Icon>
);
