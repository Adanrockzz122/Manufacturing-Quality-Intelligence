import { Link } from "@tanstack/react-router";

import { LINK } from "../../ui/link";
import { PageHeader } from "../../ui/page";

interface Entry {
  term: string;
  meaning: string;
  /** How to read it, with a small example that holds for any data. */
  read: string;
  where?:
    "/overview" | "/signals" | "/drift" | "/model" | "/queue" | "/simulator" | "/data" | "/parts";
}

/** Examples are arithmetic, never results, so they stay true when results change. */
export const ENTRIES: readonly Entry[] = [
  {
    term: "AUC",
    meaning: "How well a number separates failed parts from passed ones.",
    read: "Take one failed and one passed part at random. An AUC of 0.6 means the failed one has the higher number 6 times out of 10. 0.5 is no better than a coin.",
    where: "/model",
  },
  {
    term: "Calibrated",
    meaning: "Scores that can be read as chances.",
    read: "Of 100 parts scored 5%, about 5 should fail. A model can rank parts well and still be badly calibrated.",
    where: "/model",
  },
  {
    term: "Escape",
    meaning: "A failed part that inspection did not find.",
    read: "If 10 parts are bad and inspection finds 4, then 6 escape.",
    where: "/simulator",
  },
  {
    term: "Family",
    meaning: "Signals that rise and fall together.",
    read: "If three signals always move together, their three shifts are one event, not three. A family is a statistical group, not a machine.",
    where: "/drift",
  },
  {
    term: "Holdout",
    meaning: "The latest parts, set aside at the start and scored once at the end.",
    read: "It stands in for the future. Looking at it twice would make it part of the past.",
    where: "/queue",
  },
  {
    term: "Interval",
    meaning: "The range a figure could plausibly have, given how little data there is.",
    read: "3 failures in 50 parts is 6%, but the interval runs from about 2% to 16%. Two figures whose intervals overlap widely may not differ at all.",
    where: "/overview",
  },
  {
    term: "Measuring",
    meaning: "A shift caused by how often a signal was measured, not by its values.",
    read: "If a signal was measured on 3 parts in 10 and is now measured on 9 in 10, the process may not have changed at all.",
    where: "/drift",
  },
  {
    term: "Recall",
    meaning: "The share of all failures that were found.",
    read: "Finding 4 of 10 bad parts is a recall of 40%. Inspecting 20% of parts at random finds 20% of failures on average.",
    where: "/queue",
  },
  {
    term: "Shift index",
    meaning:
      "How differently a signal's values are spread now, compared with all earlier parts. Also called the population stability index.",
    read: "0 means the same spread. Above 0.2 is usually called a material shift. It says that something moved, not that anything is wrong.",
    where: "/signals",
  },
  {
    term: "Spread",
    meaning:
      "How much passed parts normally vary: a standard deviation that ignores extreme values.",
    read: "If most parts read 98 to 102, one spread is about 1.5, and a part reading 109 is 6 spreads above usual.",
    where: "/parts",
  },
  {
    term: "Adjusted p",
    meaning:
      "How surprising a difference would be by chance, after allowing for hundreds of tries.",
    read: "Among 590 signals, about 30 look surprising by luck alone. The adjustment removes that advantage.",
    where: "/signals",
  },
];

export function Glossary() {
  return (
    <>
      <PageHeader title="Glossary">
        What the words mean here, each with a small example. The examples are arithmetic, not
        results.
      </PageHeader>
      <dl className="max-w-prose">
        {ENTRIES.toSorted((a, b) => a.term.localeCompare(b.term)).map((entry) => (
          <div key={entry.term} className="border-t border-line py-4">
            <dt className="font-semibold">{entry.term}</dt>
            <dd className="mt-1">{entry.meaning}</dd>
            <dd className="mt-1 text-sm text-muted">
              {entry.read}{" "}
              {entry.where && (
                <Link to={entry.where} className={LINK}>
                  See it used
                </Link>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
