import { createLink } from "@tanstack/react-router";
import { useEffect, useId, type ComponentProps, type ReactNode } from "react";

import { goingBack, remember } from "../app/places";
import { ChevronLeft } from "./icons";

const PRODUCT = "Manufacturing Quality Intelligence";

/** Above the title of any page that belongs to a list. The list opens where it was left. */
export const BackLink = createLink(({ onClick, children, ...rest }: ComponentProps<"a">) => (
  <a
    {...rest}
    onClick={(event) => {
      goingBack();
      onClick?.(event);
    }}
    className="-ml-1 inline-flex min-h-6 items-center gap-0.5 text-sm text-accent underline-offset-2 hover:underline"
  >
    <ChevronLeft />
    {children}
  </a>
));

export function PageHeader({
  title,
  badge,
  back,
  actions,
  children,
}: {
  title: string;
  badge?: ReactNode;
  back?: ReactNode;
  /** What can be done with the whole page. Always in this corner. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} · ${PRODUCT}`;
    remember(title);
  }, [title]);
  return (
    <header className="mb-8">
      {back && <p className="mb-3 print:hidden">{back}</p>}
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="min-w-0 text-xl font-semibold tracking-tight wrap-anywhere">{title}</h1>
          {badge}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
      </div>
      <div className="mt-1 max-w-prose text-muted">{children}</div>
    </header>
  );
}

export function Section({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-t border-line pt-5 pb-10">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id={id} className="text-md font-semibold">
          {title}
        </h2>
        {badge}
      </div>
      {children}
    </section>
  );
}
