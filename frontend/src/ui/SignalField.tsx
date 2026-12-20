import { useId, useState } from "react";

import { matchSignals } from "../features/search";
import { INPUT } from "./field";

/** A signal by name or number. It changes only once the text names one signal. */
export function SignalField({
  label = "Signal",
  value,
  onChange,
}: {
  label?: string;
  value: string;
  onChange: (signal: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const found = text === null ? [] : matchSignals(text.padStart(/^\d+$/.test(text) ? 3 : 0, "0"));
  const unknown = text !== null && text !== "" && found.length === 0;
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-xs text-muted">
        {label}
      </label>
      <input
        id={id}
        list={`${id}-list`}
        value={text ?? value}
        autoComplete="off"
        aria-invalid={unknown}
        aria-describedby={unknown ? `${id}-problem` : undefined}
        onChange={(event) => {
          const next = event.target.value.toUpperCase();
          setText(next);
          const exact = matchSignals(next).find((name) => name === next);
          if (exact) onChange(exact);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && found[0]) {
            onChange(found[0]);
            setText(null);
          }
        }}
        onBlur={() => {
          setText(null);
        }}
        className={`h-control w-24 font-mono ${INPUT}`}
      />
      <datalist id={`${id}-list`}>
        {found.slice(0, 8).map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {unknown && (
        <p
          id={`${id}-problem`}
          role="alert"
          className="absolute top-full mt-0.5 text-xs font-medium whitespace-nowrap"
        >
          Names run from S001 to S590.
        </p>
      )}
    </div>
  );
}
