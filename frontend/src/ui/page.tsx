import { useId, type ReactNode } from "react";

export function PageHeader({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <header className="mb-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {badge}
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
