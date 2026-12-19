import type { CSSProperties, ReactNode } from "react";

import { Button } from "./Button";
import { Alert } from "./icons";

/** In pixels: on a wide screen, and on a phone where things stack. */
export type Height = number | readonly [wide: number, narrow: number];

/** Holds the space its content will take, so nothing jumps when the content arrives. */
export function Loading({ label, height }: { label: string; height: Height }) {
  const [wide, narrow] = typeof height === "number" ? [height, height] : height;
  return (
    <div
      role="status"
      data-loading
      style={{ "--wide": `${wide}px`, "--narrow": `${narrow}px` } as CSSProperties}
      className="h-(--narrow) animate-wait overflow-hidden pt-1 md:h-(--wide)"
    >
      <span className="sr-only">{label}</span>
      <div className="flex animate-pulse flex-col gap-3">
        {[38, 64, 57, 46].map((width) => (
          <span key={width} className="h-3 rounded-xs bg-line" style={{ width: `${width}%` }} />
        ))}
      </div>
    </div>
  );
}

interface MessageProps {
  title: string;
  children: ReactNode;
  action?: { label: string; run: () => void; busy?: boolean };
}

export function Empty({ title, children, action }: MessageProps) {
  return <Message title={title} action={action} body={children} edge="border-control" />;
}

export function Failed({ title, children, action }: MessageProps) {
  return (
    <div role="alert">
      <Message title={title} action={action} body={children} edge="border-ink" failed />
    </div>
  );
}

function Message({
  title,
  body,
  action,
  edge,
  failed = false,
}: {
  title: string;
  body: ReactNode;
  action: MessageProps["action"];
  edge: string;
  failed?: boolean;
}) {
  return (
    <div className={`border-l-2 py-1 pl-4 ${edge}`}>
      <p className="flex items-center gap-2 font-medium">
        {failed && <Alert />}
        {title}
      </p>
      <div className="mt-1 max-w-prose text-sm text-muted">{body}</div>
      {action && (
        <Button className="mt-3" busy={action.busy} onClick={action.run}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
