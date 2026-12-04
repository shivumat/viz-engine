// Prints the CPU slowdown Lighthouse should use for its simulated phone on this machine.
//
//   node scripts/lh-cpu-multiplier.mjs <lighthouse-report.json>
//
// Lighthouse simulates a phone by multiplying the measuring machine's own CPU time by 4. The
// phone bar (performance 0.9) was set on GitHub runners with a benchmarkIndex near 3,883; on a
// runner scoring 2,150 the same 4x makes a "phone" almost twice as slow, and pages near the bar
// fail on runner speed alone. Lighthouse's docs recommend fitting the multiplier to the machine,
// so this scales it by the runner's measured speed. It never goes above 4: a fast runner is held
// to the same bar as before, never a stricter one.
import { readFileSync } from "node:fs";

const REFERENCE_BENCHMARK_INDEX = 3883; // the runner the phone bar was set on (2 Dec 2026)
const DEFAULT_MULTIPLIER = 4;
const MIN_MULTIPLIER = 1;

const path = process.argv[2];
if (!path) {
  console.error("usage: lh-cpu-multiplier.mjs <lighthouse-report.json>");
  process.exit(2);
}
const index = JSON.parse(readFileSync(path, "utf8"))?.environment?.benchmarkIndex;
if (typeof index !== "number" || !(index > 0)) {
  // No measurement: keep Lighthouse's default rather than guess.
  console.log(DEFAULT_MULTIPLIER);
  process.exit(0);
}
const scaled = (DEFAULT_MULTIPLIER * index) / REFERENCE_BENCHMARK_INDEX;
const multiplier = Math.min(DEFAULT_MULTIPLIER, Math.max(MIN_MULTIPLIER, scaled));
console.log(multiplier.toFixed(2));
console.error(
  `benchmarkIndex ${Math.round(index)} -> cpuSlowdownMultiplier ${multiplier.toFixed(2)}`,
);
