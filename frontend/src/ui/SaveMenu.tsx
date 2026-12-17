import { DropdownMenu } from "radix-ui";
import { useState } from "react";

import { useEvidence } from "../app/evidence";
import { fileName, readTable, save, toCsv } from "../lib/csv";
import { ChevronDown } from "./icons";

interface Props {
  title: string;
  /** What it shows, in words. */
  summary: string;
  /** Finds the table to download. It is only asked for when needed. */
  table?: () => HTMLTableElement | null;
  /** Draws the picture with these lines under it. */
  image?: (footer: readonly string[]) => Promise<Blob>;
  /** Lets the owner put the table on the page while the menu is open. */
  onOpenChange?: (open: boolean) => void;
}

const ITEM =
  "flex h-8 cursor-pointer items-center px-3 text-sm outline-none data-highlighted:bg-accent-soft";

/** Copies or saves a figure together with its source, so that the caveats travel with it. */
export function SaveMenu({ title, summary, table, image, onOpenChange }: Props) {
  const { credit, source } = useEvidence();
  const [said, setSaid] = useState("");
  const say = (text: string) => {
    setSaid(text);
    setTimeout(() => {
      setSaid("");
    }, 4000);
  };
  return (
    <span className="flex items-center gap-2 print:hidden">
      <span role="status" className="text-xs text-muted">
        {said}
      </span>
      <DropdownMenu.Root onOpenChange={onOpenChange} modal={false}>
        <DropdownMenu.Trigger
          aria-label={`Save ${title}`}
          className="inline-flex h-8 items-center gap-1 rounded-sm border border-control bg-surface px-2 text-sm font-medium hover:border-ink"
        >
          Save <ChevronDown />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            className="z-30 min-w-48 rounded-sm border border-control bg-surface py-1 shadow-lg"
          >
            <DropdownMenu.Item
              className={ITEM}
              onSelect={() => {
                navigator.clipboard.writeText(`${title}. ${summary}\n${source} ${credit}`).then(
                  () => {
                    say("Copied with its source");
                  },
                  () => {
                    say("The browser did not allow copying");
                  },
                );
              }}
            >
              Copy with its source
            </DropdownMenu.Item>
            {table && (
              <DropdownMenu.Item
                className={ITEM}
                onSelect={() => {
                  const element = table();
                  if (!element) return;
                  const notes = [`${title}. ${summary}`, source, credit];
                  save(fileName(title, "csv"), toCsv(notes, readTable(element)));
                  say("Saved");
                }}
              >
                Download numbers (CSV)
              </DropdownMenu.Item>
            )}
            {image && (
              <DropdownMenu.Item
                className={ITEM}
                onSelect={() => {
                  image([source, credit]).then(
                    (blob) => {
                      save(fileName(title, "png"), blob);
                      say("Saved");
                    },
                    () => {
                      say("The picture could not be made");
                    },
                  );
                }}
              >
                Download picture (PNG)
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </span>
  );
}
