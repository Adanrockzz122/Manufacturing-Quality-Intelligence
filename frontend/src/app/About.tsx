import { Link } from "@tanstack/react-router";
import { Dialog } from "radix-ui";

import { Close } from "../ui/icons";
import { LINK } from "../ui/link";

export function About() {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="text-left text-sm text-muted hover:text-ink">
        About the data
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 max-h-[85vh] w-[min(36rem,calc(100vw-2rem))] -translate-1/2 overflow-auto rounded-md border border-line bg-surface p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-lg font-semibold">About the data</Dialog.Title>
            <Dialog.Close aria-label="Close" className="-m-1 p-1 text-muted hover:text-ink">
              <Close />
            </Dialog.Close>
          </div>
          <div className="mt-4 space-y-3">
            <p>
              SECOM records 1,567 parts from a semiconductor production line in 2008, of which 104
              failed testing. It is not aerospace data.
            </p>
            <p>
              The measurements are anonymous. A name such as <span className="font-mono">S060</span>{" "}
              is only a column position, and neighbouring signals are not known to be related.
            </p>
            <p className="text-sm text-muted">
              McCann, M. &amp; Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning
              Repository.{" "}
              <a className={LINK} href="https://doi.org/10.24432/C54305">
                doi.org/10.24432/C54305
              </a>
              . Licensed under{" "}
              <a className={LINK} href="https://creativecommons.org/licenses/by/4.0/">
                CC BY 4.0
              </a>
              . Columns were renamed and times parsed.
            </p>
            <p className="text-sm text-muted">
              <Link className={LINK} to="/reference">
                API reference
              </Link>{" "}
              for reading the results from other programs on this computer.
            </p>
            <p className="text-sm text-muted">
              An independent portfolio project, not affiliated with or endorsed by the SECOM authors
              or UCI.
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
