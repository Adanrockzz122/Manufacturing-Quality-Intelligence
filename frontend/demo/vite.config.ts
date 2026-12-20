import { copyFile, mkdir, readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Builds the public demo: plain files, for a host without a server. See docs/HOSTING.md.
 * `python -m mqi.demo` has to fill demo/public first. */

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const site = "https://adanrockzz122.github.io";
const base = "/Manufacturing-Quality-Intelligence/";
const out = join(root, "dist-demo");

const about =
  "Monitors how a semiconductor production line changed over time, and says how far each finding can be trusted. Runs entirely in your browser.";
// A host of plain files cannot send headers, so the page itself says what it may load. Python needs
// to compile WebAssembly, and nothing comes from any other site.
const policy =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";

const head: Plugin = {
  name: "demo-head",
  transformIndexHtml: (html) => ({
    // Vite adds the folder only to files that it finds in its own public folder.
    html: html.replace('href="/favicon.svg"', `href="${base}favicon.svg"`),
    tags: [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: policy },
        injectTo: "head-prepend",
      },
      { tag: "meta", attrs: { name: "referrer", content: "no-referrer" }, injectTo: "head" },
      ...Object.entries({
        "og:type": "website",
        "og:title": "Manufacturing Quality Intelligence",
        "og:description": about,
        "og:url": site + base,
        "og:image": `${site}${base}preview.png`,
        "twitter:card": "summary_large_image",
      }).map(([property, content]) => ({
        tag: "meta",
        attrs: { property, content },
        injectTo: "head" as const,
      })),
    ],
  }),
};

/** Without a server, every address needs a file of its own. Others get 404.html, which is the same
 * page and finds its way by itself. */
const pages: Plugin = {
  name: "demo-pages",
  apply: "build",
  async closeBundle() {
    const page = join(out, "index.html");
    const routes = await readFile(join(root, "src/app/router.tsx"), "utf8");
    const screens = [...routes.matchAll(/path: "\/([^"$]+)"/g)].map((match) => match[1] ?? "");
    const numbers = async (folder: string) =>
      [
        ...new Set(
          (await readdir(join(out, "answers", folder))).map((name) => /^\d+/.exec(name)?.[0]),
        ),
      ].filter((name) => name !== undefined);
    const parts = await numbers("parts");
    const events = await numbers("events");
    const periods = await numbers("periods");
    const addresses = [
      "404",
      ...screens,
      ...parts.map((part) => `parts/${part}`),
      ...parts.map((part) => `queue/${part}`),
      ...events.map((event) => `changes/${event}`),
      ...periods.map((period) => `report/${Number(period) + 1}`),
    ];
    for (const address of addresses) {
      const file = join(out, `${address}.html`);
      await mkdir(dirname(file), { recursive: true });
      await copyFile(page, file);
    }
    await copyFile(join(root, "../docs/images/overview.png"), join(out, "preview.png"));
    await copyFile(join(root, "public/favicon.svg"), join(out, "favicon.svg"));
  },
};

export default defineConfig({
  root,
  base,
  publicDir: join(here, "public"),
  define: { "import.meta.env.VITE_DEMO": JSON.stringify("true") },
  plugins: [react(), tailwindcss(), head, pages],
  worker: { format: "es" },
  build: { outDir: out, emptyOutDir: true, chunkSizeWarningLimit: 700 },
  preview: { host: "127.0.0.1", port: 4174, strictPort: true },
});
