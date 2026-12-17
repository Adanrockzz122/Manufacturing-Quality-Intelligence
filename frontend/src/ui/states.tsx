import type { ReactNode } from "react";

import { Button } from "./Button";

/** Holds the space its content will take, so nothing jumps when the content arrives. */
export function Loading({ label, height }: { label: string; height: number }) {
  return (
    <div role="status" style={{ height }} className="flex flex-col justify-end gap-3">
      <span className="sr-only">{label}</span>
      {[82, 64, 91, 47].map((width) => (
        <span
          key={width}
          className="h-3 animate-pulse rounded-xs bg-line"
          style={{ width: `${width}%` }}
        />
      ))}
    </div>
  );
}

interface MessageProps {
  title: string;
  children: ReactNode;
  action?: { label: string; run: () => void };
}

export function Empty({ title, children, action }: MessageProps) {
  return <Message title={title} action={action} body={children} edge="border-line" />;
}

export function Failed({ title, children, action }: MessageProps) {
  return (
    <div role="alert">
      <Message title={title} action={action} body={children} edge="border-ink" />
    </div>
  );
}

function Message({
  title,
  body,
  action,
  edge,
}: {
  title: string;
  body: ReactNode;
  action: MessageProps["action"];
  edge: string;
}) {
  return (
    <div className={`border-l-2 py-1 pl-4 ${edge}`}>
      <p className="font-medium">{title}</p>
      <div className="mt-1 max-w-prose text-sm text-muted">{body}</div>
      {action && (
        <Button className="mt-3" onClick={action.run}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
