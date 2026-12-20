// Compares the Python of the online demo with the real API, question by question.
//
// Usage: node demo/check.mjs, after `python -m mqi.demo`. It uses the files visitors get.

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const runtime = join(here, "public/runtime");
// Other versions of the same libraries add numbers up in another order.
const CLOSE = 1e-9;

const { loadPyodide } = await import("pyodide");
const content = JSON.parse(await readFile(join(runtime, "content.json"), "utf8"));
const folder = join(runtime, content.build);
const read = async (file) => new Uint8Array(await readFile(join(folder, file)));
const python = await loadPyodide({ indexURL: `${join(folder, "pyodide")}/` });
await python.loadPackage(content.packages, { messageCallback: () => undefined });
const extractDir = python.runPython("import site; site.getsitepackages()[0]");
for (const wheel of content.wheels)
  python.unpackArchive(await read(`wheels/${wheel}`), "wheel", { extractDir });
for (const name of content.data) {
  python.FS.mkdirTree(dirname(`/product/${name}`));
  python.FS.writeFile(`/product/${name}`, await read(`data/${name}`));
}
python.FS.mkdirTree("/work");
python.FS.chdir("/work");
const product = await python.runPythonAsync(`
import warnings
warnings.simplefilter("ignore")
from pathlib import Path
from mqi.demo.browser import Product
Product(Path("/product"))
`);
await product.open();

async function ask(method, request, body) {
  const bytes = new TextEncoder().encode(body === null ? "" : JSON.stringify(body));
  const given = await product.ask(method, `/api/${request}`, bytes, "application/json");
  const [status, , answer] = given.toJs();
  given.destroy();
  product.finish();
  return { status, text: new TextDecoder().decode(answer) };
}

/** Where two answers first differ, or undefined. */
function differ(ours, real, where = "") {
  if (typeof ours === "number" && typeof real === "number")
    return Math.abs(ours - real) <= CLOSE * Math.max(1, Math.abs(real))
      ? undefined
      : `${where}: ${ours} instead of ${real}`;
  if (ours === null || real === null || typeof ours !== "object" || typeof real !== "object")
    return ours === real ? undefined : `${where}: ${ours} instead of ${real}`;
  const names = new Set([...Object.keys(ours), ...Object.keys(real)]);
  for (const name of names) {
    const found = differ(ours[name], real[name], `${where}.${name}`);
    if (found) return found;
  }
  return undefined;
}
const parsed = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

let failed = 0;
const say = (problem, what) => {
  if (problem) failed += 1;
  console.log(`${problem ? "FAIL" : "ok  "} ${what}${problem ? `: ${problem}` : ""}`);
};

for (const { method, request, body, answer } of JSON.parse(
  await readFile(join(here, "checks.json"), "utf8"),
)) {
  const ours = await ask(method, request, body);
  const problem =
    ours.status === 200
      ? differ(parsed(ours.text), parsed(answer))
      : `${ours.status}: ${ours.text.slice(0, 300)}`;
  say(problem, `${method} ${request}`);
}

// What visitors can write: it has to work, and to be seen again.
const steps = [
  [
    "POST",
    "records",
    {
      title: "A note",
      about: "signal:S060",
      status: "open",
      content: { kind: "note", text: "x" },
    },
  ],
  ["GET", "records?kind=note", null],
  ["POST", "factory/runs", { faults: [{ kind: "heater", start: 900, size: 1 }] }],
  ["GET", "factory/runs", null],
  ["POST", "factory/runs/1/reveal", null],
  ["GET", "datasets/1", null],
  ["POST", "gym/rounds", null],
  ["POST", "datasets/simulated?lines=2", null],
  ["GET", "fleet?budget=1", null],
];
for (const [method, request, body] of steps) {
  const { status, text } = await ask(method, request, body);
  const unfinished = request === "datasets/1" && JSON.parse(text).status !== "ready";
  say(
    status >= 300 || unfinished ? `${status} ${text.slice(0, 300)}` : undefined,
    `${method} ${request}`,
  );
}
const refused = await ask("POST", "reproductions/events", null);
say(refused.status === 503 ? undefined : String(refused.status), "reproductions are refused");
say(product.saved() ? undefined : "nothing", "changes can be kept");

console.log(failed ? `${failed} failed` : "The browser's Python answers as the real product does.");
process.exit(failed ? 1 : 0);
