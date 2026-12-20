import { useSyncExternalStore } from "react";

import { LINK } from "../ui/link";
import { onStage, stageNow } from "./python";

const REPOSITORY = "https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence";

/** In the rail: what this copy of the product is. */
export function DemoNote() {
  return (
    <p className="pt-1 text-muted">
      Online demo. It runs in your browser, and what you save stays there.{" "}
      <a className={LINK} href={REPOSITORY}>
        Source code
      </a>
    </p>
  );
}

/** Starting Python takes a while, once. Without a word, the page would look stuck. */
export function Starting() {
  const stage = useSyncExternalStore(onStage, stageNow);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-6 z-60 flex justify-center print:hidden"
    >
      {stage.state === "starting" && (
        <p className="flex max-w-prose animate-enter items-center gap-3 rounded-sm bg-ink px-4 py-2 text-sm font-medium text-bg shadow-lg">
          <span
            aria-hidden="true"
            className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
          />
          {stage.text}…
        </p>
      )}
      {stage.state === "failed" && (
        <p className="max-w-prose animate-enter rounded-sm bg-ink px-4 py-2 text-sm font-medium text-bg shadow-lg">
          {stage.text} The recorded results still work.
        </p>
      )}
    </div>
  );
}
