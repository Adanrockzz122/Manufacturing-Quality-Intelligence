import { inside } from "../lib/address";
import { keep, kept } from "./storage";

/** Talks to the Python that runs in a thread of its own, and starts it when first needed. */

export interface Question {
  id: number;
  method: string;
  target: string;
  body: string;
}
export type FromPython =
  | { step: string }
  | { ready: true }
  | { failed: string }
  | { id: number; status: number; type: string; body: Uint8Array<ArrayBuffer> }
  | { save: Uint8Array<ArrayBuffer>; build: string };
export type Stage = { state: "off" | "ready" } | { state: "starting" | "failed"; text: string };

let stage: Stage = { state: "off" };
const listeners = new Set<() => void>();
const show = (next: Stage) => {
  stage = next;
  for (const notify of listeners) notify();
};
export const stageNow = () => stage;
export const onStage = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

export const pythonAsked = () => stage.state === "starting" || stage.state === "ready";

let saved: Promise<boolean> | undefined;
/** Whether this browser holds anything the visitor saved on an earlier visit. */
export const savedHere = () => {
  saved ??= Promise.all([kept(), fetch(inside("/runtime/content.json"))]).then(
    async ([found, answer]) =>
      found !== undefined && found.build === ((await answer.json()) as { build: string }).build,
    () => false,
  );
  return saved;
};

const waiting = new Map<
  number,
  { resolve: (answer: Response) => void; reject: (why: Error) => void }
>();
let worker: Worker | undefined;
let last = 0;

function stop(why: string) {
  worker?.terminate();
  worker = undefined;
  show({ state: "failed", text: why });
  for (const { reject } of waiting.values()) reject(new Error(why));
  waiting.clear();
}

function start(): Worker {
  show({ state: "starting", text: "Starting Python in your browser" });
  const made = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  made.onerror = () => {
    stop("Python could not start in this browser.");
  };
  made.onmessage = ({ data }: MessageEvent<FromPython>) => {
    if ("step" in data) show({ state: "starting", text: data.step });
    else if ("ready" in data) show({ state: "ready" });
    else if ("failed" in data) stop(data.failed);
    else if ("save" in data) {
      // A private window may refuse to keep anything. The visit itself still works.
      keep({ build: data.build, database: data.save }).catch(() => undefined);
    } else {
      const { id, status, type, body } = data;
      const empty = status === 204;
      waiting.get(id)?.resolve(
        new Response(empty ? null : body, {
          status,
          headers: empty ? {} : { "content-type": type },
        }),
      );
      waiting.delete(id);
    }
  };
  return made;
}

export function askPython(method: string, target: string, body: string): Promise<Response> {
  worker ??= start();
  const id = ++last;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker?.postMessage({ id, method, target, body } satisfies Question);
  });
}
