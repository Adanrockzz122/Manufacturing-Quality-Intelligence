import { AlertDialog } from "radix-ui";
import { useRef, type ReactNode } from "react";

import { Button } from "./Button";

interface AskProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** What is lost, and whether anything brings it back. */
  children: ReactNode;
  /** The button that goes ahead, named after what it does. */
  action: string;
  /** The way out, which has the focus first. */
  keep?: string;
  onConfirm: () => void;
}

/** Asks before anything that cannot be undone, in the same words and the same place everywhere. */
export function Ask({
  open,
  onOpenChange,
  title,
  children,
  action,
  keep = "Keep",
  onConfirm,
}: AskProps) {
  const opener = useRef<Element | null>(null);
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="scrim z-40" />
        <AlertDialog.Content
          className="dialog fixed top-1/3 left-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] -translate-1/2 rounded-md border border-line bg-surface p-6 shadow-lg"
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const back = opener.current;
            // What opened this may have gone with the thing it removed.
            const place =
              back instanceof HTMLElement && back.isConnected
                ? back
                : document.getElementById("main");
            place?.focus({ preventScroll: true });
          }}
        >
          <AlertDialog.Title className="text-md font-semibold wrap-anywhere">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-muted">
            {children}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <AlertDialog.Cancel asChild>
              <Button>{keep}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button look="final" onClick={onConfirm}>
                {action}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
