import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  lazyRouteComponent,
  redirect,
} from "@tanstack/react-router";

import { readGallerySearch } from "../gallery/search";
import { PageHeader } from "../ui/page";
import { AppShell } from "./AppShell";
import { Planned } from "./Planned";
import { EXPERIMENTAL, MONITORING } from "./screens";

const root = createRootRoute({
  component: AppShell,
  notFoundComponent: () => (
    <PageHeader title="There is no page here">
      The address may be mistyped.{" "}
      <Link to="/overview" className="text-accent underline underline-offset-2">
        Go to the overview
      </Link>
    </PageHeader>
  ),
});

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- how this router redirects
    throw redirect({ to: "/overview", replace: true });
  },
});

const [overview, signals] = MONITORING;
const [queue, model, simulator] = EXPERIMENTAL;
const planned = <P extends string>(path: P) =>
  createRoute({ getParentRoute: () => root, path, component: () => <Planned path={path} /> });

export const galleryRoute = createRoute({
  getParentRoute: () => root,
  path: "/gallery",
  validateSearch: readGallerySearch,
  component: lazyRouteComponent(() => import("../gallery/Gallery"), "Gallery"),
});

export const createAppRouter = () =>
  createRouter({
    routeTree: root.addChildren([
      home,
      planned(overview.path),
      planned(signals.path),
      planned(queue.path),
      planned(model.path),
      planned(simulator.path),
      galleryRoute,
    ]),
    scrollRestoration: true,
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
