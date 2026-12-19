import { Check } from "./icons";

/** Where someone is in a job of several steps, and what is still to come. */
export function Steps({ steps, at }: { steps: readonly string[]; at: number }) {
  return (
    <ol aria-label="Steps" className="mb-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === at ? "step" : undefined}
          className={`flex items-center gap-2 ${index === at ? "font-medium" : "text-muted"}`}
        >
          <span
            className={`flex size-6 items-center justify-center rounded-full border text-xs tabular-nums ${index === at ? "border-accent bg-accent text-on-accent" : index < at ? "border-accent text-accent" : "border-control"}`}
          >
            {index < at ? <Check /> : index + 1}
          </span>
          {step}
          {index < at && <span className="sr-only">, done</span>}
        </li>
      ))}
    </ol>
  );
}
