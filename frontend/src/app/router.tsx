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
  DRIFT_DEFAULTS,
  PARTS_DEFAULTS,
  QUEUE_DEFAULTS,
  readDriftSearch,
  readOverviewSearch,
  readPartsSearch,
  readQueueSearch,
  readSignalsSearch,
  SIGNALS_DEFAULTS,
  type DriftSearch,
  type PartsSearch,
  type QueueSearch,
  type SignalsSearch,
} from "../features/search";
import { readPolicySearch, type PolicySearch } from "../features/simulator/policy";
import {
  CHALLENGE_DEFAULTS,
  LAB_DEFAULTS,
  LESSON_DEFAULTS,
  PLAN_DEFAULTS,
  readChallengeSearch,
  readEvidenceSearch,
  readLabSearch,
  readLessonSearch,
  readPlanSearch,
  readWholeSearch,
  type EvidenceSearch,
  type ChallengeSearch,
  type PlanSearch,
  type LessonSearch,
  type LabSearch,
  type WholeSearch,
} from "../features/evidence/search";
import {
  CHART_DEFAULTS,
  COMPARE_DEFAULTS,
  readChartSearch,
  PAIR_DEFAULTS,
  readCompareSearch,
  readPairSearch,
  readRuleSearch,
  readTimeSearch,
  RULE_DEFAULTS,
  TIME_DEFAULTS,
  type ChartSearch,
  type CompareSearch,
  type PairSearch,
  type RuleSearch,
  type TimeSearch,
} from "../features/workbench/search";
import { GALLERY_DEFAULTS, readGallerySearch } from "../gallery/search";
import { PageHeader } from "../ui/page";
import { AppShell } from "./AppShell";
import { keepPlaces } from "./places";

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

const partNumber = {
  parse: ({ partId }: { partId: string }) => {
    const id = Number(partId);
    // False means the address does not match, so the "no page here" message shows.
    return Number.isInteger(id) && id >= 1 && id < 2 ** 31 && { partId: id };
  },
  stringify: ({ partId }: { partId: number }) => ({ partId: String(partId) }),
};

const part = createRoute({
  getParentRoute: () => root,
  path: "/queue/$partId",
  params: partNumber,
  validateSearch: (raw: Partial<QueueSearch> & SearchSchemaInput) => readQueueSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(QUEUE_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/queue/Part"), "QueuePart"),
});

const parts = createRoute({
  getParentRoute: () => root,
  path: "/parts",
  validateSearch: (raw: Partial<PartsSearch> & SearchSchemaInput) => readPartsSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(PARTS_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/parts/Parts"), "Parts"),
});

const anyPart = createRoute({
  getParentRoute: () => root,
  path: "/parts/$partId",
  params: partNumber,
  validateSearch: (raw: Partial<PartsSearch> & SearchSchemaInput) => readPartsSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(PARTS_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/queue/Part"), "AnyPart"),
});

const changes = createRoute({
  getParentRoute: () => root,
  path: "/changes",
  validateSearch: (raw: Record<string, unknown>): { plans?: "all" } => ({
    plans: raw.plans === "all" ? "all" : undefined,
  }),
  component: lazyRouteComponent(() => import("../features/changes/Changes"), "Changes"),
});

const changeEvent = createRoute({
  getParentRoute: () => root,
  path: "/changes/$event",
  params: {
    parse: ({ event }: { event: string }) => {
      const number = Number(event);
      return Number.isInteger(number) && number >= 1 && number <= 1000 && { event: number };
    },
    stringify: ({ event }: { event: number }) => ({ event: String(event) }),
  },
  component: lazyRouteComponent(() => import("../features/changes/EventPage"), "EventPage"),
});

const driftMap = createRoute({
  getParentRoute: () => root,
  path: "/drift",
  validateSearch: (raw: Partial<DriftSearch> & SearchSchemaInput) => readDriftSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(DRIFT_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/drift/Drift"), "Drift"),
});

const data = createRoute({
  getParentRoute: () => root,
  path: "/data",
  component: lazyRouteComponent(() => import("../features/data/Data"), "Data"),
});

const report = createRoute({
  getParentRoute: () => root,
  path: "/report/$period",
  params: {
    parse: ({ period }: { period: string }) => {
      const number = Number(period);
      return Number.isInteger(number) && number >= 1 && number <= 99 && { period: number };
    },
    stringify: ({ period }: { period: number }) => ({ period: String(period) }),
  },
  component: lazyRouteComponent(() => import("../features/report/PeriodReport"), "PeriodReport"),
});

const reference = createRoute({
  getParentRoute: () => root,
  path: "/reference",
  component: lazyRouteComponent(() => import("../features/reference/Reference"), "Reference"),
});

const glossary = createRoute({
  getParentRoute: () => root,
  path: "/glossary",
  component: lazyRouteComponent(() => import("../features/reference/Glossary"), "Glossary"),
});

const charts = createRoute({
  getParentRoute: () => root,
  path: "/charts",
  validateSearch: (raw: Partial<ChartSearch> & SearchSchemaInput) => readChartSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(CHART_DEFAULTS)] },
  component: lazyRouteComponent(
    () => import("../features/workbench/ControlCharts"),
    "ControlCharts",
  ),
});

const compare = createRoute({
  getParentRoute: () => root,
  path: "/compare",
  validateSearch: (raw: Partial<CompareSearch> & SearchSchemaInput) =>
    readCompareSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(COMPARE_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/workbench/Compare"), "Compare"),
});

const time = createRoute({
  getParentRoute: () => root,
  path: "/time",
  validateSearch: (raw: Partial<TimeSearch> & SearchSchemaInput) => readTimeSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(TIME_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/workbench/TimeMachine"), "TimeMachine"),
});

const alerts = createRoute({
  getParentRoute: () => root,
  path: "/alerts",
  validateSearch: (raw: Partial<RuleSearch> & SearchSchemaInput) => readRuleSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(RULE_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/workbench/AlertRules"), "AlertRules"),
});

const evidence = createRoute({
  getParentRoute: () => root,
  path: "/evidence",
  validateSearch: (raw: Partial<EvidenceSearch> & SearchSchemaInput) =>
    readEvidenceSearch({ ...raw }),
  component: lazyRouteComponent(() => import("../features/evidence/Evidence"), "Evidence"),
});

const challenge = createRoute({
  getParentRoute: () => root,
  path: "/challenge",
  validateSearch: (raw: Partial<ChallengeSearch> & SearchSchemaInput) =>
    readChallengeSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(CHALLENGE_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/evidence/Challenge"), "Challenge"),
});

const plan = createRoute({
  getParentRoute: () => root,
  path: "/plan",
  validateSearch: (raw: Partial<PlanSearch> & SearchSchemaInput) => readPlanSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(PLAN_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/evidence/Plan"), "Plan"),
});

const lesson = createRoute({
  getParentRoute: () => root,
  path: "/lesson",
  validateSearch: (raw: Partial<LessonSearch> & SearchSchemaInput) => readLessonSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(LESSON_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/evidence/Lesson"), "Lesson"),
});

const lab = createRoute({
  getParentRoute: () => root,
  path: "/lab",
  validateSearch: (raw: Partial<LabSearch> & SearchSchemaInput) => readLabSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(LAB_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/evidence/FaultLab"), "FaultLab"),
});

const whole = createRoute({
  getParentRoute: () => root,
  path: "/whole",
  validateSearch: (raw: Partial<WholeSearch> & SearchSchemaInput) => readWholeSearch({ ...raw }),
  component: lazyRouteComponent(() => import("../features/evidence/Whole"), "Whole"),
});

const pair = createRoute({
  getParentRoute: () => root,
  path: "/pair",
  validateSearch: (raw: Partial<PairSearch> & SearchSchemaInput) => readPairSearch({ ...raw }),
  search: { middlewares: [stripSearchParams(PAIR_DEFAULTS)] },
  component: lazyRouteComponent(() => import("../features/workbench/PairPage"), "PairPage"),
});

const notes = createRoute({
  getParentRoute: () => root,
  path: "/notes",
  component: lazyRouteComponent(() => import("../features/records/Notes"), "AllNotes"),
});

const cases = createRoute({
  getParentRoute: () => root,
  path: "/cases",
  component: lazyRouteComponent(() => import("../features/records/Cases"), "Cases"),
});

/** Numbers of saved records. Anything else shows the "no page here" message. */
const recordNumber = (text: string) => {
  const id = Number(text);
  return Number.isInteger(id) && id >= 1 && id < 2 ** 31 ? id : undefined;
};

const oneCase = createRoute({
  getParentRoute: () => root,
  path: "/cases/$caseId",
  params: {
    parse: ({ caseId }: { caseId: string }) => {
      const id = recordNumber(caseId);
      return id !== undefined && { caseId: id };
    },
    stringify: ({ caseId }: { caseId: number }) => ({ caseId: String(caseId) }),
  },
  component: lazyRouteComponent(() => import("../features/records/Cases"), "CasePage"),
});

const saved = createRoute({
  getParentRoute: () => root,
  path: "/saved",
  component: lazyRouteComponent(() => import("../features/records/Saved"), "SavedViews"),
});

const reports = createRoute({
  getParentRoute: () => root,
  path: "/reports",
  component: lazyRouteComponent(() => import("../features/records/Reports"), "Reports"),
});

const edition = createRoute({
  getParentRoute: () => root,
  path: "/reports/$edition",
  params: {
    parse: ({ edition }: { edition: string }) => {
      const id = recordNumber(edition);
      return id !== undefined && { edition: id };
    },
    stringify: ({ edition }: { edition: number }) => ({ edition: String(edition) }),
  },
  component: lazyRouteComponent(() => import("../features/records/Reports"), "EditionPage"),
});

const datasets = createRoute({
  getParentRoute: () => root,
  path: "/datasets",
  component: lazyRouteComponent(() => import("../features/plant/Datasets"), "Datasets"),
});

const dataset = createRoute({
  getParentRoute: () => root,
  path: "/datasets/$dataset",
  params: {
    parse: ({ dataset }: { dataset: string }) => {
      const id = recordNumber(dataset);
      return id !== undefined && { dataset: id };
    },
    stringify: ({ dataset }: { dataset: number }) => ({ dataset: String(dataset) }),
  },
  component: lazyRouteComponent(() => import("../features/plant/Datasets"), "DatasetPage"),
});

const fleet = createRoute({
  getParentRoute: () => root,
  path: "/fleet",
  component: lazyRouteComponent(() => import("../features/plant/Tools"), "Fleet"),
});

const experiments = createRoute({
  getParentRoute: () => root,
  path: "/experiments",
  component: lazyRouteComponent(() => import("../features/plant/Tools"), "Experiments"),
});

const gaugeStudy = createRoute({
  getParentRoute: () => root,
  path: "/gauge",
  component: lazyRouteComponent(() => import("../features/plant/Tools"), "GaugeStudy"),
});

const capability = createRoute({
  getParentRoute: () => root,
  path: "/capability",
  component: lazyRouteComponent(() => import("../features/plant/Tools"), "Capability"),
});

const reduce = createRoute({
  getParentRoute: () => root,
  path: "/reduce",
  component: lazyRouteComponent(() => import("../features/plant/Tools"), "MeasureLess"),
});

const methods = createRoute({
  getParentRoute: () => root,
  path: "/methods",
  component: lazyRouteComponent(() => import("../features/plant/Tools"), "Methods"),
});

const landscapeRoute = createRoute({
  getParentRoute: () => root,
  path: "/landscape",
  component: lazyRouteComponent(() => import("../features/factory/Landscape"), "Landscape"),
});

const askRoute = createRoute({
  getParentRoute: () => root,
  path: "/ask",
  component: lazyRouteComponent(() => import("../features/factory/Ask"), "Ask"),
});

const causalRoute = createRoute({
  getParentRoute: () => root,
  path: "/causal",
  component: lazyRouteComponent(() => import("../features/factory/Ask"), "Causal"),
});

const factoryRoute = createRoute({
  getParentRoute: () => root,
  path: "/factory",
  component: lazyRouteComponent(() => import("../features/factory/Factory"), "Factory"),
});

const gymRoute = createRoute({
  getParentRoute: () => root,
  path: "/gym",
  component: lazyRouteComponent(() => import("../features/factory/Factory"), "Gym"),
});

const loopRoute = createRoute({
  getParentRoute: () => root,
  path: "/loop",
  component: lazyRouteComponent(() => import("../features/factory/Loop"), "Loop"),
});

const forecastsRoute = createRoute({
  getParentRoute: () => root,
  path: "/forecasts",
  component: lazyRouteComponent(() => import("../features/factory/Forecasts"), "Forecasts"),
});

const gymRound = createRoute({
  getParentRoute: () => root,
  path: "/gym/$round",
  params: {
    parse: ({ round }: { round: string }) => {
      const id = recordNumber(round);
      return id !== undefined && { round: id };
    },
    stringify: ({ round }: { round: number }) => ({ round: String(round) }),
  },
  component: lazyRouteComponent(() => import("../features/factory/Factory"), "GymRound"),
});

const SUBJECTS = ["model", "change-dating", "events", "failure-monitor", "whole-process"] as const;
const dossierRoute = createRoute({
  getParentRoute: () => root,
  path: "/dossier",
  validateSearch: (
    raw: { subject?: unknown } & SearchSchemaInput,
  ): { subject: (typeof SUBJECTS)[number] } => ({
    subject: SUBJECTS.find((s) => s === raw.subject) ?? "model",
  }),
  component: lazyRouteComponent(() => import("../features/factory/Ask"), "Dossier"),
});

const sandbox = createRoute({
  getParentRoute: () => root,
  path: "/sandbox",
  validateSearch: (raw: { part?: unknown } & SearchSchemaInput): { part?: number } => {
    const part = Number(raw.part);
    return Number.isInteger(part) && part > 0 && part < 2 ** 31 ? { part } : {};
  },
  component: lazyRouteComponent(() => import("../features/model/Sandbox"), "Sandbox"),
});

const refitting = createRoute({
  getParentRoute: () => root,
  path: "/refitting",
  component: lazyRouteComponent(() => import("../features/model/Adaptation"), "Refitting"),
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

export function createAppRouter() {
  const router = createRouter({
    routeTree: root.addChildren([
      home,
      overview,
      signals,
      changes,
      changeEvent,
      driftMap,
      parts,
      anyPart,
      data,
      report,
      charts,
      compare,
      time,
      alerts,
      pair,
      notes,
      cases,
      oneCase,
      saved,
      reports,
      edition,
      datasets,
      sandbox,
      landscapeRoute,
      askRoute,
      causalRoute,
      factoryRoute,
      gymRoute,
      gymRound,
      loopRoute,
      forecastsRoute,
      dossierRoute,
      refitting,
      dataset,
      fleet,
      experiments,
      gaugeStudy,
      capability,
      reduce,
      methods,
      evidence,
      challenge,
      plan,
      lesson,
      lab,
      whole,
      queue,
      part,
      model,
      simulator,
      reference,
      glossary,
      gallery,
    ]),
    basepath: import.meta.env.BASE_URL,
    scrollRestoration: true,
    // The code of a screen is fetched while the pointer is still on its way to the click.
    defaultPreload: "intent",
  });
  keepPlaces(router);
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
