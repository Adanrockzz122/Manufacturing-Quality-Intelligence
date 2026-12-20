import { inside } from "../lib/address";
import { pythonAsked, savedHere, askPython } from "./python";

/** The online demo has no server. Usual requests are answered from files that were recorded from
 * the real API. Everything else is answered by the same Python code, inside this browser. */

interface Index {
  /** For each kind of address, the settings that have a file, and for which numbers or signals.
   * "#" stands for that number or signal. */
  get: Record<string, { settings: string[]; of: string[] }>;
  /** A path and body to the name of its file. */
  post: Record<string, string>;
  /** Kinds of address whose answers depend on what the visitor saved. */
  personal: string[];
}

const folder = inside("/answers/");
let index: Promise<Index> | undefined;
const readIndex = () => {
  index ??= fetch(`${folder}index.json`).then((answer) => {
    if (!answer.ok) throw new Error(String(answer.status));
    return answer.json() as Promise<Index>;
  });
  // A lost connection must not be remembered.
  index.catch(() => {
    index = undefined;
  });
  return index;
};

/** One way to write a request, the same as in src/mqi/demo/ask.py. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  const pairs = Object.entries(value).filter(([, v]) => v !== undefined);
  pairs.sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${pairs.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
}

/** The recorded file for a request, if it has one. */
export function fileFor(
  known: Index,
  method: string,
  path: string,
  query: string,
  body: string,
  saved: boolean,
): string | undefined {
  if (method === "POST") {
    try {
      return known.post[`${path} ${canonical(JSON.parse(body))}`];
    } catch {
      return undefined;
    }
  }
  if (method !== "GET") return undefined;
  const about = /(?<=\/)(S\d{3}|\d+)(?=\/|$)/.exec(path)?.[0];
  const shape = about ? path.replace(`/${about}`, "/#") : path;
  // Before anything is saved, every list of saved things is empty.
  if (known.personal.includes(shape)) return saved ? undefined : path;
  const settings = query.split("&").sort().join("&");
  const kind = known.get[shape];
  if (!kind?.settings.includes(settings) || (about && !kind.of.includes(about))) return undefined;
  return settings ? `${path}~${settings.replaceAll("=", "-").replaceAll("&", "~")}` : path;
}

export async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.slice(url.pathname.indexOf("/api/") + 5);
  const query = url.search.slice(1);
  const body = request.method === "GET" ? "" : await request.text();
  const file = fileFor(
    await readIndex(),
    request.method,
    path,
    query,
    body,
    pythonAsked() || (await savedHere()),
  );
  if (file !== undefined) {
    const recorded = await fetch(`${folder}${file}.json`, { signal: request.signal });
    if (!recorded.ok) throw new Error(String(recorded.status));
    return recorded;
  }
  return askPython(request.method, `/api/${path}${url.search}`, body);
}
