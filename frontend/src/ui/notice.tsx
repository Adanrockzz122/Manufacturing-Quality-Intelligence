import { useSyncExternalStore } from "react";

import { Check } from "./icons";

/** Long enough to read a few words, short enough never to need closing. */
const LASTS = 3500;

let said: { text: string; id: number } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const show = (next: typeof said) => {
  said = next;
  for (const notify of listeners) notify();
};
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

/** Says that something was done, when the page itself would not make it plain. */
export function tell(text: string) {
  clearTimeout(timer);
  show({ text, id: (said?.id ?? 0) + 1 });
  timer = setTimeout(() => {
    show(null);
  }, LASTS);
}

/** One line at the foot of the window. It never takes the focus or a click. */
export function Notice() {
  const now = useSyncExternalStore(subscribe, () => said);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-6 z-60 flex justify-center print:hidden"
    >
      {now && (
        <p
          key={now.id}
          className="flex animate-enter items-center gap-2 rounded-sm bg-ink px-4 py-2 text-sm font-medium text-bg shadow-lg"
        >
          <Check /> {now.text}
        </p>
      )}
    </div>
  );
}
