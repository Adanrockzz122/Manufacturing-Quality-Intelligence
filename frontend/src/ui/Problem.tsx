import type { ReactNode } from "react";

import { Alert } from "./icons";

/** What went wrong, beside the thing that went wrong. Always on the page, so it is announced. */
export function Problem({
  children,
  className = "mt-2",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div role="alert">
      {children ? (
        <p className={`flex max-w-prose items-start gap-2 text-sm font-medium ${className}`}>
          <span className="mt-0.5">
            <Alert />
          </span>
          <span>{children}</span>
        </p>
      ) : null}
    </div>
  );
}
