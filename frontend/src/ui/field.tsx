import { useId, useState, type ComponentProps, type ReactNode } from "react";

import { Alert } from "./icons";

export const INPUT =
  "rounded-sm border border-control bg-surface px-2 text-sm text-ink transition-colors duration-150 placeholder:text-muted hover:border-ink disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-muted aria-invalid:border-2 aria-invalid:border-ink";
export const FIELD_LABEL = "mb-1 block text-sm";

interface Shared {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What to write, or what it is for. It stays while someone types. */
  hint?: ReactNode;
  /** What is wrong with the text and how to put it right. Shown once the field was left. */
  problem?: string | false;
  /** Widths and so on, for the whole field. */
  className?: string;
}

function useField({ hint, problem }: Pick<Shared, "hint" | "problem">) {
  const id = useId();
  const [left, setLeft] = useState(false);
  const wrong = left && problem ? problem : undefined;
  return {
    id,
    wrong,
    control: {
      id,
      "aria-invalid": wrong !== undefined || undefined,
      "aria-describedby":
        [wrong && `${id}-problem`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined,
      onBlur: () => {
        setLeft(true);
      },
    },
  };
}

function Frame({
  id,
  label,
  hint,
  wrong,
  className = "",
  children,
}: {
  id: string;
  label: string;
  hint: ReactNode;
  wrong: string | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`max-w-full ${className}`}>
      <label htmlFor={id} className={FIELD_LABEL}>
        {label}
      </label>
      {children}
      {wrong && (
        <p id={`${id}-problem`} className="mt-1 flex items-start gap-1.5 text-sm font-medium">
          <span className="mt-0.5">
            <Alert />
          </span>
          {wrong}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 max-w-prose text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

type Own = keyof Shared | "id" | "onBlur";

export function TextField({
  label,
  value,
  onChange,
  hint,
  problem,
  unit,
  numeric = false,
  narrow = false,
  className = "w-full max-w-prose",
  ...rest
}: Shared & {
  /** Stands after the field, such as "%". */
  unit?: string;
  numeric?: boolean;
  /** For a short value under a long label, which then stays on one line. */
  narrow?: boolean;
} & Omit<ComponentProps<"input">, Own>) {
  const { id, wrong, control } = useField({ hint, problem });
  return (
    <Frame id={id} label={label} hint={hint} wrong={wrong} className={className}>
      <div className={`relative ${narrow ? "w-40 max-w-full" : ""}`}>
        <input
          autoComplete="off"
          {...rest}
          {...control}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className={`h-control w-full ${numeric ? "text-right tabular-nums" : ""} ${unit ? "pr-8" : ""} ${INPUT}`}
        />
        {unit && (
          <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted">
            {unit}
          </span>
        )}
      </div>
    </Frame>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  hint,
  problem,
  mono = false,
  className = "w-full max-w-prose",
  ...rest
}: Shared & { mono?: boolean } & Omit<ComponentProps<"textarea">, Own>) {
  const { id, wrong, control } = useField({ hint, problem });
  return (
    <Frame id={id} label={label} hint={hint} wrong={wrong} className={className}>
      <textarea
        spellCheck={!mono}
        {...rest}
        {...control}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className={`block w-full py-1.5 ${mono ? "font-mono" : ""} ${INPUT}`}
      />
    </Frame>
  );
}
