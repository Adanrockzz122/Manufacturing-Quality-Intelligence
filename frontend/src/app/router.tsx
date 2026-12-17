import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  lazyRouteComponent,
  redirect,
  stripSearchParams,
  type SearchSchemaInput,
} from "@tanstack/react-router";

import {
  QUEUE_DEFAULTS,
  readOverviewSearch,
  readQueueSearch,
  readSignalsSearch,
  SIGNALS_DEFAULTS,
  type QueueSearch,
  type SignalsSearch,
} from "../features/search";
import { readPolicySearch, type PolicySearch } from "../features/simulator/policy";
import { GALLERY_DEFAULTS, readGallerySearch } from "../gallery/search";
import { PageHeader } from "../ui/page";
import { AppShell } from "./AppShell";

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

const overview = createRoute({
  getParentRoute: () => root,
  path: "/overview",
  validateSearch: readOverviewSearch,
  component: lazyRouteComponent(() => import("../features/overview/Overview"), "Overview"),
});

// Defaults are left out of the address, which keeps shared links short.
const signals = createRoute({
  getParentRoute: () => root,
  path: "/signals",
  // The marker lets links leave out anything that has a default.
  validateSearch: (raw: Partial<SignalsSearch> & SearchSchemaInput) =>
    readSignalsSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(SIGNALS_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/signals/Signals"), "Signals"),
});

const queue = createRoute({
  getParentRoute: () => root,
  path: "/queue",
  validateSearch: (raw: Partial<QueueSearch> & SearchSchemaInput) => readQueueSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(QUEUE_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/queue/Queue"), "Queue"),
});

const part = createRoute({
  getParentRoute: () => root,
  path: "/queue/$partId",
  params: {
    parse: ({ partId }: { partId: string }) => {
      const id = Number(partId);
      // False means the address does not match, so the "no page here" message shows.
      return Number.isInteger(id) && id >= 1 && id < 2 ** 31 && { partId: id };
    },
    stringify: ({ partId }: { partId: number }) => ({ partId: String(partId) }),
  },
  validateSearch: (raw: Partial<QueueSearch> & SearchSchemaInput) => readQueueSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(QUEUE_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/queue/Part"), "Part"),
});

const model = createRoute({
  getParentRoute: () => root,
  path: "/model",
  component: lazyRouteComponent(() => import("../features/model/Model"), "Model"),
});

const simulator = createRoute({
  getParentRoute: () => root,
  path: "/simulator",
  validateSearch: (raw: PolicySearch & SearchSchemaInput) => readPolicySearch({ ...raw }),
  component: lazyRouteComponent(() => import("../features/simulator/Simulator"), "Simulator"),
});

const gallery = createRoute({
  getParentRoute: () => root,
  path: "/gallery",
  validateSearch: readGallerySearch,
  search: { middlewares: [stripSearchParams(GALLERY_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../gallery/Gallery"), "Gallery"),
});

export const createAppRouter = () =>
  createRouter({
    routeTree: root.addChildren([home, overview, signals, queue, part, model, simulator, gallery]),
    scrollRestoration: true,
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
