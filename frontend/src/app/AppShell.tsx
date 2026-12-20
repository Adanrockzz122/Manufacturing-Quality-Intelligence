import { Link, Outlet, useLocation, useMatches } from "@tanstack/react-router";
import { Dialog } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";

import { DEMO } from "../demo/demo";
import { DemoNote, Starting } from "../demo/DemoNote";
import { SaveView } from "../features/records/Saved";
import { ChevronDown, Close, Menu } from "../ui/icons";
import { Notice } from "../ui/notice";
import { About } from "./About";
import { ApiStatus } from "./ApiStatus";
import { FOOT } from "./foot";
import { Palette } from "./Palette";
import { SignInGate, WhoAmI } from "./SignIn";
import { GROUPS, type ScreenPath } from "./screens";
import { StartGate } from "./StartGate";
import { Tour, TourLink } from "./Tour";
import { setTheme, THEMES, useTheme } from "./theme";

export function AppShell() {
  const [open, setOpen] = useState(false);
  // The page on show, which is not yet the one in the address while its code is on the way.
  const page = useMatches({ select: (matches) => matches.at(-1)?.pathname });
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

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-bg px-4 lg:hidden print:hidden">
        <Wordmark />
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger
            aria-label="Open menu"
            className="-mr-3 flex size-11 items-center justify-center rounded-sm"
          >
            <Menu />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="scrim z-30" />
            <Dialog.Content
              aria-describedby={undefined}
              className="sheet fixed inset-y-0 right-0 z-40 w-72 max-w-[85vw] border-l border-line bg-bg"
            >
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <Dialog.Close
                aria-label="Close menu"
                className="absolute top-1.5 right-1 z-10 flex size-11 items-center justify-center rounded-sm"
              >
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
            {/* Past this width, a row of a table is too long to follow with the eye. */}
            <div key={page} className="max-w-384 animate-enter">
              <Outlet />
            </div>
          </SignInGate>
        </StartGate>
        <Tour />
      </main>
      <PageName page={page} />
      <Notice />
      {DEMO && <Starting />}
    </div>
  );
}

/** A new page is silent to a screen reader, because nothing reloads. This says where it is now. */
function PageName({ page }: { page: string | undefined }) {
  const [name, setName] = useState("");
  const first = useRef(true);
  useEffect(() => {
    // The browser itself names the first page.
    if (first.current) {
      first.current = false;
      return;
    }
    const wait = setTimeout(() => {
      setName(document.title);
    }, 100);
    return () => {
      clearTimeout(wait);
    };
  }, [page]);
  return (
    <p aria-live="polite" className="sr-only">
      {name}
    </p>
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

/** The search always stays. On a low window or a phone the foot scrolls with the screens, so that
 * they keep their room. */
function Rail({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5 pb-3">
        <Wordmark />
        <div className="mt-5">
          <Palette onNavigate={onNavigate} />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        <nav
          aria-label="Main"
          className="flex-1 space-y-2 px-4 pt-1 pb-4 tall:min-h-0 tall:overflow-y-auto tall:overscroll-contain"
        >
          {GROUPS.map((group) => (
            <Group key={group.title} {...group} onNavigate={onNavigate} />
          ))}
        </nav>
        <div className="space-y-1 border-t border-line px-4 pt-3 pb-4 text-sm">
          <SaveView onNavigate={onNavigate} />
          <TourLink onNavigate={onNavigate} />
          <About />
          <FootLink to="/glossary" onNavigate={onNavigate}>
            Glossary
          </FootLink>
          <FootLink to="/gallery" onNavigate={onNavigate}>
            Design gallery
          </FootLink>
          <ThemeSelect />
          {DEMO ? <DemoNote /> : <ApiStatus />}
          <WhoAmI />
        </div>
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
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Search and links can lead to a screen whose place in the rail is out of sight.
    if (here) list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [here, pathname]);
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
        className={`-mx-2 flex h-7 w-[calc(100%+1rem)] items-center justify-between rounded-sm px-2 text-xs text-muted transition-colors duration-150 pointer-coarse:h-10 ${here ? "cursor-default!" : "hover:text-ink"}`}
      >
        {title}
        {!here && (
          <span className={`transition-transform duration-150 ${shown ? "rotate-180" : ""}`}>
            <ChevronDown />
          </span>
        )}
      </button>
      <div
        id={id}
        className={`grid transition-[grid-template-rows,visibility] duration-200 ease-settle ${shown ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr]"}`}
      >
        <ul ref={list} className="-mx-2 min-h-0 overflow-hidden px-2">
          {screens.map((screen) => (
            <li key={screen.path}>
              <RailLink to={screen.path} onNavigate={onNavigate}>
                {screen.name}
              </RailLink>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RailLink({
  to,
  onNavigate,
  children,
}: {
  to: ScreenPath;
  onNavigate?: () => void;
  children: string;
}) {
  return (
    <Link
      to={to}
      // A screen stays current whatever its address holds.
      activeOptions={{ includeSearch: false }}
      onClick={onNavigate}
      // The bar at its edge marks the current screen without relying on colour.
      className="-mx-2 flex h-7.5 items-center rounded-sm px-2 -outline-offset-2! transition-colors duration-150 hover:bg-accent-soft aria-[current=page]:bg-accent-soft aria-[current=page]:font-medium aria-[current=page]:shadow-[inset_3px_0_var(--accent)] pointer-coarse:h-10"
    >
      {children}
    </Link>
  );
}

function FootLink({
  to,
  onNavigate,
  children,
}: {
  to: "/gallery" | "/glossary";
  onNavigate?: () => void;
  children: string;
}) {
  return (
    <Link to={to} activeOptions={{ includeSearch: false }} onClick={onNavigate} className={FOOT}>
      {children}
    </Link>
  );
}

function ThemeSelect() {
  const theme = useTheme();
  return (
    <label className="flex items-center justify-between text-muted">
      Theme
      <span className="relative">
        <select
          value={theme}
          onChange={(event) => {
            const chosen = THEMES.find((option) => option === event.target.value);
            if (chosen) setTheme(chosen);
          }}
          className="h-7 appearance-none rounded-sm border border-control bg-surface pr-7 pl-2 text-ink transition-colors duration-150 hover:border-ink pointer-coarse:h-10"
        >
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
        <span className="pointer-events-none absolute inset-y-0 right-1.5 flex items-center text-ink">
          <ChevronDown />
        </span>
      </span>
    </label>
  );
}
