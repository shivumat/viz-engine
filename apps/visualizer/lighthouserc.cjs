// Lighthouse CI budgets (D20, D48) against the production build. Run once per form factor:
//   LH_FORM_FACTOR=mobile  lhci autorun --config=lighthouserc.cjs
//   LH_FORM_FACTOR=desktop lhci autorun --config=lighthouserc.cjs
// The CI job starts `next start` and warms every URL first: Lighthouse's simulated throttling
// charges a cold server's first responses to whichever page it measures first.
//
// Each page runs 3 times and the median run is asserted, because single runs vary by a few
// points. SEO is not asserted: the site is noindex until launch (D37), which caps that score.
const desktop = process.env.LH_FORM_FACTOR === "desktop";
const BASE = process.env.LH_BASE_URL ?? "http://localhost:4310";

/** One page of each kind the Visualizer draws. */
const PAGES = [
  "/",
  "/sorting/bubble-sort",
  "/sorting/merge-sort",
  "/sorting/compare",
  "/graphs/dijkstra",
  "/backtracking/n-queens",
  "/dynamic-programming/knapsack",
  "/complexity/big-o-growth",
];

module.exports = {
  ci: {
    collect: {
      url: PAGES.map((p) => BASE + p),
      numberOfRuns: 3,
      settings: {
        ...(desktop ? { preset: "desktop" } : {}),
        // The phone's CPU slowdown, fitted to this runner (scripts/lh-cpu-multiplier.mjs); CI
        // sets it, and a local run keeps Lighthouse's default of 4.
        ...(!desktop && process.env.LH_CPU_MULTIPLIER
          ? { throttling: { cpuSlowdownMultiplier: Number(process.env.LH_CPU_MULTIPLIER) } }
          : {}),
        chromeFlags: "--headless=new --no-sandbox",
      },
    },
    assert: {
      assertions: {
        "categories:performance": [
          "error",
          { minScore: desktop ? 0.95 : 0.9, aggregationMethod: "median-run" },
        ],
        "categories:accessibility": ["error", { minScore: 1, aggregationMethod: "median-run" }],
        "cumulative-layout-shift": [
          "error",
          { maxNumericValue: 0.05, aggregationMethod: "median-run" },
        ],
      },
    },
    upload: {
      target: "filesystem",
      // Outside .lighthouseci, which the next form factor's `collect` clears.
      outputDir: `lighthouse-reports/${desktop ? "desktop" : "mobile"}`,
    },
  },
};
