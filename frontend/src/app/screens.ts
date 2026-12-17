/** Monitoring leads the product. Anything resting on the risk model is a marked experiment (D-013). */
export const MONITORING = [
  { path: "/overview", name: "Overview" },
  { path: "/changes", name: "Changes" },
  { path: "/signals", name: "Signals" },
  { path: "/drift", name: "Drift map" },
  { path: "/whole", name: "Whole process" },
  { path: "/parts", name: "Parts" },
  { path: "/data", name: "Data" },
] as const;

/** For asking questions of one's own. */
export const WORKBENCH = [
  { path: "/charts", name: "Control charts" },
  { path: "/compare", name: "Compare" },
  { path: "/time", name: "Time machine" },
  { path: "/alerts", name: "Alert rules" },
] as const;

/** How far any of this can be believed. */
export const EVIDENCE = [
  { path: "/evidence", name: "Claims" },
  { path: "/challenge", name: "Challenge a claim" },
  { path: "/plan", name: "How much data?" },
  { path: "/lab", name: "Fault lab" },
  { path: "/lesson", name: "Fool yourself" },
] as const;

export const EXPERIMENTAL = [
  { path: "/queue", name: "Inspection queue" },
  { path: "/model", name: "Model" },
  { path: "/simulator", name: "Policy simulator" },
] as const;

export const GROUPS = [
  { title: "Monitoring", screens: MONITORING },
  { title: "Workbench", screens: WORKBENCH },
  { title: "Evidence", screens: EVIDENCE },
  { title: "Experimental", screens: EXPERIMENTAL },
] as const;

export type ScreenPath = (typeof GROUPS)[number]["screens"][number]["path"];
