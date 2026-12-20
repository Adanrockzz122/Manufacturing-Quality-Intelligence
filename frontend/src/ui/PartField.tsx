import { useId, useState } from "react";

import { INPUT } from "./field";

/** A part number. It changes when the field is left or Enter is pressed, not at every digit. */
export function PartField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | undefined;
  onChange: (part: number | undefined) => void;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined ? "" : String(value));
  const usable = /^\d{0,9}$/.test(shown) && shown !== "0";
  const commit = () => {
    // Text that is no number stays, beside what is wrong with it.
    if (text === null || !usable) return;
    onChange(text === "" ? undefined : Number(text));
    setText(null);
  };
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-xs text-muted">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        value={shown}
        aria-invalid={!usable}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
        onBlur={commit}
        aria-describedby={usable ? undefined : `${id}-problem`}
        className={`h-control w-28 tabular-nums ${INPUT}`}
      />
      {!usable && (
        <p
          id={`${id}-problem`}
          role="alert"
          className="absolute top-full mt-0.5 text-xs font-medium whitespace-nowrap"
        >
          Use a whole number from 1.
        </p>
      )}
    </div>
  );
}
