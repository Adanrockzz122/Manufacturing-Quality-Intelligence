/// <reference lib="webworker" />
import type { PyodideInterface } from "pyodide";

import { inside } from "../lib/address";
import { currentContent, kept } from "./storage";
import type { FromPython, Question } from "./python";

/** Python with the product's own API, in a thread of its own so that the page stays quick. */

interface Content {
  build: string;
  packages: string[];
  wheels: string[];
  data: string[];
}
interface Product {
  open(): Promise<void>;
  ask(method: string, target: string, body: Uint8Array, kind: string): Promise<Proxied>;
  finish(): void;
  saved(): Bytes | undefined;
}
/** The part of the in-memory file system that is used here. */
interface Disk {
  mkdirTree(path: string): void;
  writeFile(path: string, content: Uint8Array): void;
  chdir(path: string): void;
}
interface Bytes {
  toJs(): Uint8Array<ArrayBuffer>;
  destroy(): void;
}
interface Proxied {
  toJs(options: object): [number, Record<string, string>, Uint8Array<ArrayBuffer>];
  destroy(): void;
}

const say = (message: FromPython, hand: Transferable[] = []) => {
  self.postMessage(message, { transfer: hand });
};
const get = async (file: string) => {
  const answer = await fetch(file);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
};

async function start(): Promise<{ product: Product; build: string }> {
  say({
    step: "Fetching Python for your browser. It takes about half a minute, and 50 MB the first time",
  });
  const content = (await currentContent()) as Content;
  const runtime = inside(`/runtime/${content.build}/`);
  const { loadPyodide } = (await import(
    /* @vite-ignore */ new URL(`${runtime}pyodide/pyodide.mjs`, self.location.origin).href
  )) as { loadPyodide: (options: object) => Promise<PyodideInterface> };
  const python = await loadPyodide({ indexURL: `${runtime}pyodide/` });
  const [, files, wheels] = await Promise.all([
    python.loadPackage(content.packages, {
      messageCallback: () => undefined,
      // Checked when the demo was built. Safari fails this check on files it has kept.
      checkIntegrity: false,
    }),
    Promise.all(
      content.data.map(async (name) => [name, await get(`${runtime}data/${name}`)] as const),
    ),
    Promise.all(content.wheels.map((name) => get(`${runtime}wheels/${name}`))),
  ]);
  const disk = python.FS as Disk;
  say({ step: "Starting the product's own code" });
  const extractDir = python.runPython("import site; site.getsitepackages()[0]") as string;
  for (const wheel of wheels) python.unpackArchive(wheel, "wheel", { extractDir });
  for (const [name, bytes] of files) {
    disk.mkdirTree(`/product/${name}`.replace(/\/[^/]*$/, ""));
    disk.writeFile(`/product/${name}`, bytes);
  }
  const before = await kept().catch(() => undefined);
  if (before?.build === content.build) disk.writeFile("/product/product.sqlite", before.database);
  disk.mkdirTree("/work");
  disk.chdir("/work");
  const product = (await python.runPythonAsync(`
import warnings
warnings.simplefilter("ignore")
from pathlib import Path
from mqi.demo.browser import Product
Product(Path("/product"))
`)) as Product;
  await product.open();
  return { product, build: content.build };
}

const started = start();
started.then(
  () => {
    say({ step: "Working it out" });
  },
  (why: unknown) => {
    console.error(why);
    say({ failed: "Python could not start in this browser. It needs about 1 GB of memory." });
  },
);

// Python does one thing at a time, so questions wait for each other.
let turn: Promise<void> = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<Question>) => {
  turn = turn.then(async () => {
    const { product, build } = await started;
    const { id, method, target, body } = data;
    const given = await product.ask(
      method,
      target,
      new TextEncoder().encode(body),
      "application/json",
    );
    const [status, headers, bytes] = given.toJs({ dict_converter: Object.fromEntries });
    given.destroy();
    say({ id, status, type: headers["content-type"] ?? "application/json", body: bytes }, [
      bytes.buffer,
    ]);
    // Only now has the wait been worth it.
    say({ ready: true });
    if (method === "GET") return;
    product.finish();
    const database = product.saved();
    if (database === undefined) return;
    const copy = database.toJs();
    database.destroy();
    say({ save: copy, build }, [copy.buffer]);
  });
  // The reason is already on its way through started.
  turn = turn.catch(() => undefined);
};
