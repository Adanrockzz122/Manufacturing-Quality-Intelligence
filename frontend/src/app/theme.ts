import { useSyncExternalStore } from "react";

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const KEY = "mqi-theme";
const listeners = new Set<() => void>();

function stored(): Theme {
  try {
    return THEMES.find((theme) => theme === localStorage.getItem(KEY)) ?? "system";
  } catch {
    return "system"; // Storage can be blocked. The choice then lasts until the page closes.
  }
}

let current = stored();

function show(theme: Theme) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

export function setTheme(theme: Theme) {
  current = theme;
  show(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // See stored().
  }
  for (const notify of listeners) notify();
}

export function startTheme() {
  show(current);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    for (const notify of listeners) notify();
  });
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => current);
}

/** The colours in use, so that anything drawn by script redraws when they change. */
export function useAppearance(): "light" | "dark" {
  return useSyncExternalStore(subscribe, () =>
    current === "system"
      ? matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : current,
  );
}

export type Token =
  "bg" | "surface" | "ink" | "muted" | "line" | "accent" | `shift-${0 | 1 | 2 | 3 | 4}`;

/** A token's current colour. Custom properties keep `light-dark()` as text, so a real
 * property has to resolve it. */
export function readTokens<T extends Token>(names: readonly T[]): Record<T, string> {
  const probe = document.createElement("span");
  // Without this, the reduced-motion rule animates each change and the old colour is read.
  probe.style.setProperty("transition", "none", "important");
  document.body.append(probe);
  const colours = names.map((name) => {
    probe.style.color = `var(--${name})`;
    return [name, getComputedStyle(probe).color] as const;
  });
  probe.remove();
  return Object.fromEntries(colours) as Record<T, string>;
}
