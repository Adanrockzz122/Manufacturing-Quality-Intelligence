import type { ComponentProps } from "react";

const LOOK = {
  primary: "bg-accent text-on-accent hover:opacity-90",
  quiet: "border border-control bg-surface hover:border-ink",
};

interface Props extends ComponentProps<"button"> {
  look?: keyof typeof LOOK;
}

export function Button({ look = "quiet", type = "button", className = "", ...rest }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex h-8 items-center justify-center gap-2 rounded-sm px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${LOOK[look]} ${className}`}
      {...rest}
    />
  );
}
