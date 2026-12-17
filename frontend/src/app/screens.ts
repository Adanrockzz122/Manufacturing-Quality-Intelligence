interface Screen {
  path: string;
  name: string;
  /** The question this screen answers, from docs/PROJECT_SPEC.md. */
  question: string;
  batch: number;
}

/** Monitoring leads the product. Anything resting on the risk model is a marked experiment (D-013). */
export const MONITORING = [
  {
    path: "/overview",
    name: "Overview",
    question: "When did failures rise, and what changed?",
    batch: 13,
  },
  {
    path: "/signals",
    name: "Signals",
    question: "Which signals shifted, and which differ in failed parts?",
    batch: 13,
  },
] as const satisfies Screen[];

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
] as const satisfies Screen[];
