import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { Dialog } from "radix-ui";
import { useId, useState } from "react";

import { ChevronDown, Close, Menu } from "../ui/icons";
import { About } from "./About";
import { ApiStatus } from "./ApiStatus";
import { SaveView } from "../features/records/Saved";
import { Palette } from "./Palette";
import { SignInGate, WhoAmI } from "./SignIn";
import { GROUPS, type ScreenPath } from "./screens";
import { StartGate } from "./StartGate";
import { Tour, TourLink } from "./Tour";
import { setTheme, THEMES, useTheme } from "./theme";

export function AppShell() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] print:block">
      <a
        href="#main"
        className="sr-only z-50 bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <header className="sticky top-0 hidden h-dvh border-r border-line lg:block print:hidden">
        <Rail />
      </header>

      <header className="sticky top-0 z-20 flex h-12 items-center justify-between border-b border-line bg-bg px-4 lg:hidden print:hidden">
        <Wordmark />
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger aria-label="Open menu" className="-mr-2 p-2">
            <Menu />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-30 bg-black/50" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 right-0 z-40 w-64 border-l border-line bg-bg"
            >
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <Dialog.Close aria-label="Close menu" className="absolute top-2 right-2 p-2">
                <Close />
              </Dialog.Close>
              <Rail
                onNavigate={() => {
                  setOpen(false);
                }}
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </header>

      <main id="main" tabIndex={-1} className="px-4 py-6 outline-none md:px-8 md:py-8">
        <StartGate>
          <SignInGate>
            <Outlet />
          </SignInGate>
        </StartGate>
        <Tour />
      </main>
    </div>
  );
}

function Wordmark() {
  return (
    <span className="flex items-center gap-2.5 text-sm leading-4 font-semibold">
      <svg viewBox="0 0 22 22" className="size-5.5 shrink-0" aria-hidden="true">
        <path
          d="M1.5 22v-6M5.5 22v-9M9.5 22v-5M17.5 22v-8M21 22v-5"
          stroke="var(--muted)"
          strokeWidth="2"
        />
        <path d="M13.5 22V1" stroke="var(--shift-3)" strokeWidth="2" />
      </svg>
      <span>
        Manufacturing
        <br />
        Quality Intelligence
      </span>
    </span>
  );
}

function Rail({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-5">
      <Wordmark />
      <div className="mt-6">
        <Palette onNavigate={onNavigate} />
      </div>
      <nav aria-label="Main" className="mt-5 space-y-3">
        {GROUPS.map((group) => (
          <Group key={group.title} {...group} onNavigate={onNavigate} />
        ))}
      </nav>
      <div className="mt-auto space-y-3 pt-8">
        <div>
          <RailLink to="/glossary" onNavigate={onNavigate}>
            Glossary
          </RailLink>
          <RailLink to="/gallery" onNavigate={onNavigate}>
            Design gallery
          </RailLink>
        </div>
        <SaveView onNavigate={onNavigate} />
        <TourLink onNavigate={onNavigate} />
        <About />
        <ThemeSelect />
        <ApiStatus />
        <WhoAmI />
      </div>
    </div>
  );
}

/** Closed groups keep the rail short. The one holding the current screen is always open. */
function Group({
  title,
  screens,
  onNavigate,
}: {
  title: string;
  screens: (typeof GROUPS)[number]["screens"];
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  const holds = (list: (typeof GROUPS)[number]["screens"]) =>
    list.some((s) => pathname === s.path || pathname.startsWith(`${s.path}/`));
  const here = holds(screens);
  const elsewhere = GROUPS.some((g) => g.title !== title && holds(g.screens));
  // Unless someone chose, only the group in use is open, or Monitoring on a screen of no group.
  const [open, setOpen] = useState<boolean | null>(null);
  const shown = here || (open ?? (title === "Monitoring" && !elsewhere));
  const id = useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={shown}
        aria-controls={id}
        // The current group cannot be closed, or the reader would lose their place.
        aria-disabled={here}
        onClick={() => {
          if (!here) setOpen(!shown);
        }}
        className="mb-1 flex h-6 w-full items-center justify-between text-xs text-muted hover:text-ink"
      >
        {title}
        {!here && (
          <span className={`transition-transform duration-150 ${shown ? "rotate-180" : ""}`}>
            <ChevronDown />
          </span>
        )}
      </button>
      <ul id={id} hidden={!shown}>
        {screens.map((screen) => (
          <li key={screen.path}>
            <RailLink to={screen.path} onNavigate={onNavigate}>
              {screen.name}
            </RailLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RailLink({
  to,
  onNavigate,
  children,
}: {
  to: ScreenPath | "/gallery" | "/glossary";
  onNavigate?: () => void;
  children: string;
}) {
  return (
    <Link
      to={to}
      // A screen stays current whatever its address holds.
      activeOptions={{ includeSearch: false }}
      onClick={onNavigate}
      className="-mx-2 flex h-7.5 items-center rounded-sm px-2 transition-colors duration-150 hover:bg-accent-soft aria-[current=page]:bg-accent-soft aria-[current=page]:font-medium"
    >
      {children}
    </Link>
  );
}

function ThemeSelect() {
  const theme = useTheme();
  return (
    <label className="flex items-center justify-between text-sm text-muted">
      Theme
      <select
        value={theme}
        onChange={(event) => {
          const chosen = THEMES.find((option) => option === event.target.value);
          if (chosen) setTheme(chosen);
        }}
        className="h-7 rounded-sm border border-control bg-surface px-1 text-ink"
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
