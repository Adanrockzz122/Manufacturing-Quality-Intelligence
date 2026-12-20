/** Whether this is the public demo, which has no server behind it. See docs/HOSTING.md. */
export const DEMO = import.meta.env.VITE_DEMO === "true";

/** Where the work is done and things are kept. */
export const HERE = DEMO ? "in your browser" : "on this computer";
