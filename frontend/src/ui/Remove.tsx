import { useState, type ReactNode } from "react";

import { Button } from "./Button";
import { Ask } from "./Confirm";

/** A button that deletes something for good, after asking. */
export function Remove({
  what,
  children,
  onConfirm,
  busy,
  action = "Delete",
}: {
  /** Its name, so that the question cannot be about the wrong thing. */
  what: string;
  children: ReactNode;
  onConfirm: () => void;
  busy?: boolean;
  action?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        look="plain"
        busy={busy}
        aria-label={`${action} ${what}`}
        onClick={(event) => {
          // Safari leaves a clicked button without the focus, which then has nowhere to return to.
          event.currentTarget.focus();
          setOpen(true);
        }}
      >
        {action}
      </Button>
      <Ask
        open={open}
        onOpenChange={setOpen}
        title={`${action} ${what}?`}
        action={action}
        onConfirm={onConfirm}
      >
        {children}
      </Ask>
    </>
  );
}
