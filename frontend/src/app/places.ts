import type { AnyRouter } from "@tanstack/react-router";

import type { Found } from "./lookup";

/** Where each page was left: how far down, and on which link. */
const left = new Map<string, { top: number; link: string | null }>();
let returning = false;

/** Call before going back to a list, so that it opens where it was left. */
export const goingBack = () => {
  returning = true;
};

/** The browser's own Back button restores a page by itself. This does it for links that go back. */
export function keepPlaces(router: AnyRouter) {
  router.subscribe("onBeforeNavigate", ({ fromLocation, pathChanged }) => {
    if (!fromLocation || !pathChanged) return;
    const at = document.activeElement;
    left.set(fromLocation.pathname, {
      top: scrollY,
      link: at instanceof HTMLAnchorElement && at.closest("main") ? at.pathname : null,
    });
  });
  router.subscribe("onRendered", ({ toLocation }) => {
    if (!returning) return;
    returning = false;
    const place = left.get(toLocation.pathname);
    if (!place) return;
    // After the router has put the page at its top.
    requestAnimationFrame(() => {
      scrollTo({ top: place.top, behavior: "instant" });
      if (place.link === null) return;
      [...document.querySelectorAll<HTMLAnchorElement>("main a")]
        .find((link) => link.pathname === place.link)
        ?.focus({ preventScroll: true });
    });
  });
}

const RECENT = 6;
let recent: Found[] = [];

/** Pages opened since the product was, newest first, without the current one. */
export const recentPages = () =>
  recent.filter(
    (page) =>
      !page.address.startsWith(`${location.pathname}?`) && page.address !== location.pathname,
  );

export function remember(title: string) {
  const address = location.pathname + location.search;
  const key = `recent ${location.pathname}`;
  recent = [{ key, title, kind: "recent", address }, ...recent.filter((p) => p.key !== key)].slice(
    0,
    RECENT,
  );
}
