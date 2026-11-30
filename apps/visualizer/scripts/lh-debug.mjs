// TEMPORARY diagnostic (bigo-phone-perf branch only; removed before the PR):
// run Lighthouse (mobile) N times on one URL, and for each run print TBT and the heaviest
// operations inside every long main-thread task, from the trace.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const lhciDir = require.resolve("@lhci/cli/package.json");
const fromLhci = createRequire(lhciDir);
const lighthouse = (await import(pathToFileURL(fromLhci.resolve("lighthouse")).href)).default;
const { launch } = await import(pathToFileURL(fromLhci.resolve("chrome-launcher")).href);

const [url, runs = "5"] = process.argv.slice(2);
for (let i = 1; i <= Number(runs); i++) {
  const chrome = await launch({ chromeFlags: ["--headless=new", "--no-sandbox"] });
  try {
    const result = await lighthouse(url, { port: chrome.port, output: "json", logLevel: "error" });
    const a = result.lhr.audits;
    const ev = result.artifacts.Trace.traceEvents;
    const nav = ev.find((e) => e.name === "navigationStart")?.ts ?? ev[0].ts;
    // The page's main thread: the CrRendererMain with the most task time.
    const mains = ev.filter((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain");
    const busy = (m) =>
      ev
        .filter((e) => e.pid === m.pid && e.tid === m.tid && e.name === "RunTask")
        .reduce((s, e) => s + (e.dur ?? 0), 0);
    const main = mains.sort((x, y) => busy(y) - busy(x))[0];
    const on = ev.filter((e) => e.pid === main?.pid && e.tid === main?.tid && e.ph === "X");
    const tasks = on.filter((e) => e.name === "RunTask" && e.dur > 50_000 && e.ts > nav);
    console.log(
      `run ${i}: perf ${Math.round(result.lhr.categories.performance.score * 100)}, TBT ${Math.round(a["total-blocking-time"].numericValue)} ms, ${tasks.length} long tasks`,
    );
    for (const task of tasks.slice(0, 5)) {
      const inside = on
        .filter(
          (e) =>
            e !== task && e.ts >= task.ts && e.ts + e.dur <= task.ts + task.dur && e.dur > 5_000,
        )
        .map((e) => {
          const d = e.args?.data ?? {};
          const where =
            d.functionName || d.url
              ? ` ${d.functionName ?? ""}@${String(d.url ?? "")
                  .split("/")
                  .pop()}`
              : "";
          return `${e.name}${where} ${Math.round(e.dur / 1000)}ms`;
        })
        .slice(0, 12);
      console.log(
        `  task at ${Math.round((task.ts - nav) / 1000)} ms, ${Math.round(task.dur / 1000)} ms: ${inside.join(" | ")}`,
      );
    }
  } finally {
    await chrome.kill();
  }
}
