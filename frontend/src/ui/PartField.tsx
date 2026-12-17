import { useId, useState } from "react";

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
    if (text !== null && usable) onChange(text === "" ? undefined : Number(text));
    setText(null);
  };
  return (
    <div>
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
        className="h-8 w-28 rounded-sm border border-control bg-surface px-2 text-sm tabular-nums aria-invalid:border-2 aria-invalid:border-ink"
      />
    </div>
  );
}
