/** Monitoring leads the product. Anything resting on the risk model is a marked experiment (D-013). */
export const MONITORING = [
  { path: "/overview", name: "Overview" },
  { path: "/signals", name: "Signals" },
] as const;

export const EXPERIMENTAL = [
  { path: "/queue", name: "Inspection queue" },
  { path: "/model", name: "Model" },
  { path: "/simulator", name: "Policy simulator" },
] as const;
