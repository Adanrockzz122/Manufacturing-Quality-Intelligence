/** Monitoring leads the product. Anything resting on the risk model is a marked experiment (D-013). */
export const MONITORING = [
  { path: "/overview", name: "Overview" },
  { path: "/signals", name: "Signals" },
] as const;

/** Each screen's question comes from docs/PROJECT_SPEC.md. */
export const EXPERIMENTAL = [
  {
    path: "/queue",
    name: "Inspection queue",
    question: "How would the model rank these parts?",
    batch: 14,
  },
  {
    path: "/model",
    name: "Model",
    question: "Can I trust this model, and is it drifting?",
    batch: 15,
  },
  {
    path: "/simulator",
    name: "Policy simulator",
    question: "What would an inspection policy need to achieve to pay off?",
    batch: 15,
  },
] as const;
