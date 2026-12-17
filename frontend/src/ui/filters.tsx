import { Select, Slider, Switch, ToggleGroup } from "radix-ui";
import { useId } from "react";

import { Check, ChevronDown, SearchIcon } from "./icons";

const LABEL = "mb-1 block text-xs text-muted";

interface Field<T> {
  label: string;
  value: T;
  onChange: (value: T) => void;
}

export interface Option<T extends string> {
  value: T;
  label: string;
}

export function SearchField({
  label,
  value,
  onChange,
  placeholder,
}: Field<string> & { placeholder?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-muted">
          <SearchIcon />
        </span>
        <input
          id={id}
          type="search"
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className="h-8 w-44 rounded-sm border border-control bg-surface pr-2 pl-8 text-sm placeholder:text-muted"
        />
      </div>
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
}: Field<T> & { options: readonly Option<T>[] }) {
  const id = useId();
  return (
    <div>
      <span id={id} className={LABEL}>
        {label}
      </span>
      <Select.Root
        value={value}
        onValueChange={(next) => {
          const chosen = options.find((option) => option.value === next);
          if (chosen) onChange(chosen.value);
        }}
      >
        <Select.Trigger
          aria-labelledby={id}
          className="flex h-8 min-w-36 items-center justify-between gap-2 rounded-sm border border-control bg-surface pr-2 pl-3 text-sm hover:border-ink"
        >
          <Select.Value />
          <ChevronDown />
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            position="popper"
            sideOffset={4}
            className="z-30 min-w-(--radix-select-trigger-width) rounded-sm border border-control bg-surface py-1 text-sm shadow-lg"
          >
            <Select.Viewport>
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  className="flex h-8 items-center gap-2 pr-4 pl-2 outline-none data-highlighted:bg-accent-soft"
                >
                  <span className="w-4">
                    <Select.ItemIndicator>
                      <Check />
                    </Select.ItemIndicator>
                  </span>
                  <Select.ItemText>{option.label}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

/** For two to four short choices that are worth seeing at once. */
export function ChoiceField<T extends string>({
  label,
  value,
  onChange,
  options,
}: Field<T> & { options: readonly Option<T>[] }) {
  const id = useId();
  return (
    <div>
      <span id={id} className={LABEL}>
        {label}
      </span>
      <ToggleGroup.Root
        type="single"
        value={value}
        aria-labelledby={id}
        onValueChange={(next) => {
          // Radix reports an empty string when the active choice is pressed again.
          const chosen = options.find((option) => option.value === next);
          if (chosen) onChange(chosen.value);
        }}
        className="inline-flex min-h-8 max-w-full flex-wrap rounded-sm border border-control bg-surface p-0.5"
      >
        {options.map((option) => (
          <ToggleGroup.Item
            key={option.value}
            value={option.value}
            className="min-h-6.5 rounded-xs px-2.5 text-sm text-muted transition-colors duration-150 hover:text-ink data-[state=on]:bg-accent-soft data-[state=on]:font-medium data-[state=on]:text-ink"
          >
            {option.label}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </div>
  );
}

export function SwitchField({ label, value, onChange }: Field<boolean>) {
  const id = useId();
  return (
    <div className="flex h-8 items-center gap-2 self-end">
      <Switch.Root
        id={id}
        checked={value}
        onCheckedChange={onChange}
        className="h-5 w-9 rounded-full bg-control transition-colors duration-150 data-[state=checked]:bg-accent"
      >
        <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-surface transition-transform duration-150 data-[state=checked]:translate-x-4.5" />
      </Switch.Root>
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
    </div>
  );
}

export function RangeField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  format,
}: Field<number> & { min: number; max: number; step: number; format: (value: number) => string }) {
  const id = useId();
  return (
    <div className="w-56">
      <div className="mb-1 flex justify-between text-xs">
        <span id={id} className="text-muted">
          {label}
        </span>
        <span className="font-medium tabular-nums">{format(value)}</span>
      </div>
      <Slider.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([next]) => {
          if (next !== undefined) onChange(next);
        }}
        className="relative flex h-8 touch-none items-center"
      >
        <Slider.Track className="relative h-1 grow rounded-full bg-line">
          <Slider.Range className="absolute h-full rounded-full bg-accent" />
        </Slider.Track>
        <Slider.Thumb
          aria-labelledby={id}
          aria-valuetext={format(value)}
          className="block size-4 rounded-full border-2 border-accent bg-surface"
        />
      </Slider.Root>
    </div>
  );
}

export function DateField({ label, value, onChange }: Field<string>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="h-8 rounded-sm border border-control bg-surface px-2 text-sm"
      />
    </div>
  );
}
