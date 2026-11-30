// JavaScript budgets (D48), measured on the production build (`pnpm build` first).
//
// A page's first-load JavaScript is every chunk its prerendered HTML references, so the
// budgets follow what a visitor actually downloads, not the size of the whole build. three.js is
// budgeted on its own: it loads only on the DP and Big-O pages, after the page has painted, and
// this config fails outright if any page's HTML ever starts loading it up front.
import fs from "node:fs";
import path from "node:path";

const __dirname = import.meta.dirname;

const APP = path.join(__dirname, ".next/server/app");
const CHUNKS = path.join(__dirname, ".next/static/chunks");

if (!fs.existsSync(APP))
  throw new Error("No production build: run `pnpm build` before size-limit.");

/** The chunks a prerendered page loads up front. */
function firstLoad(page) {
  const html = fs.readFileSync(path.join(APP, page), "utf8");
  const srcs = [...html.matchAll(/src="\/_next\/static\/chunks\/([^"]+\.js)"/g)].map((m) => m[1]);
  return [...new Set(srcs)].map((f) => path.join(".next/static/chunks", f));
}

/** Every prerendered HTML page in the build. */
function allPages(dir = APP, rel = "") {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) return allPages(dir, r);
    return e.name.endsWith(".html") ? [r] : [];
  });
}

// three.js: the one chunk holding the renderer's library code (the surface's own code also names
// WebGLRenderer, so pick the largest such chunk).
const threeChunk = fs
  .readdirSync(CHUNKS)
  .filter((f) => f.endsWith(".js"))
  .map((f) => ({ f, buf: fs.readFileSync(path.join(CHUNKS, f)) }))
  .filter(({ buf }) => buf.includes("WebGLRenderer"))
  .sort((a, b) => b.buf.length - a.buf.length)[0];
if (!threeChunk) throw new Error("three.js chunk not found in the build.");

const eager = allPages().filter((p) => firstLoad(p).some((c) => c.endsWith(threeChunk.f)));
if (eager.length)
  throw new Error(
    `three.js must load lazily, but these pages load it up front: ${eager.join(", ")}`,
  );

export default [
  {
    name: "Home: first-load JS",
    path: firstLoad("index.html"),
    gzip: true,
    limit: "215 kB",
  },
  {
    name: "Algorithm page (bubble sort): first-load JS",
    path: firstLoad("sorting/bubble-sort.html"),
    gzip: true,
    limit: "285 kB",
  },
  {
    name: "Algorithm page with a surface (knapsack): first-load JS",
    path: firstLoad("dynamic-programming/knapsack.html"),
    gzip: true,
    limit: "285 kB",
  },
  {
    name: "three.js (DP and Big-O only, after first paint)",
    path: path.join(".next/static/chunks", threeChunk.f),
    gzip: true,
    limit: "145 kB",
  },
];
