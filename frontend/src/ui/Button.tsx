import { useId, type ComponentProps } from "react";

const LOOK = {
  primary: "bg-accent text-on-accent hover:bg-accent-strong",
  quiet: "border border-control bg-surface hover:border-ink active:bg-accent-soft",
  /** For tools that stand beside content and should not compete with it. */
  plain: "text-muted hover:bg-accent-soft hover:text-ink",
  /** The last step of something that cannot be undone. Only ever inside a question. */
  final: "bg-ink text-bg hover:opacity-85",
};
const OFF = "cursor-not-allowed border border-line bg-transparent text-muted";

export const buttonLook = (look: keyof typeof LOOK) =>
  `relative inline-flex h-control items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${LOOK[look]}`;

interface Props extends ComponentProps<"button"> {
  look?: keyof typeof LOOK;
  /** What it is waiting for. The button then does nothing, and this says what would change that. */
  needs?: string | false;
  /** Its own request is under way. It keeps its size and the focus, and ignores more clicks. */
  busy?: boolean;
}

export function Button({
  look = "quiet",
  type = "button",
  className = "",
  needs,
  busy = false,
  onClick,
  children,
  ...rest
}: Props) {
  const id = useId();
  const off = Boolean(needs);
  const button = (
    <button
      type={type}
      // Not `disabled`, which would drop the focus and hide the reason from a screen reader.
      aria-disabled={off || busy || undefined}
      aria-busy={busy || undefined}
      aria-describedby={off ? id : undefined}
      onClick={(event) => {
        // Also stops a form that was sent with the Enter key.
        if (off || busy) event.preventDefault();
        else onClick?.(event);
      }}
      className={`${off ? buttonLook(look).replace(LOOK[look], OFF) : buttonLook(look)} ${needs === undefined ? className : ""}`}
      {...rest}
    >
      {busy && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="size-3.5 animate-spinner rounded-full border-2 border-current border-t-transparent" />
        </span>
      )}
      <span
        className={`inline-flex items-center gap-1.5 transition-opacity ${busy ? "opacity-0 delay-150" : ""}`}
      >
        {children}
      </span>
    </button>
  );
  if (needs === undefined) return button;
  return (
    <span className={`inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
      {button}
      {off && (
        <span id={id} className="text-sm text-muted">
          {needs}
        </span>
      )}
    </span>
  );
}
