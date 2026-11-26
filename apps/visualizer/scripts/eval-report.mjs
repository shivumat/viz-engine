/**
 * Builds evals/step-tutor/eval-report.json, the EvalReport (eval-kit v1) behind
 * shivumat.me/evals/step-tutor (D21), from:
 * - the labelled-sample run (evals/step-tutor/baselines/step-tutor-labels.json, `pnpm eval:tutor`):
 *   the contradiction rate with its 95% interval against the 3% bar;
 * - evals/step-tutor/report.json (`pnpm tutor report`): coverage, the grounding check, cost.
 * No model calls.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseReportSpec, readRun, toEvalReport } from "@shivumat/eval-kit";

const evals = new URL("../../../evals/step-tutor/", import.meta.url);
const SITE = "https://visualizer-nine-alpha.vercel.app";

const run = readRun(fileURLToPath(new URL("baselines/step-tutor-labels.json", evals)));
const tutor = JSON.parse(readFileSync(new URL("report.json", evals), "utf8"));
const labels = readFileSync(new URL("labels.jsonl", evals), "utf8")
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l));
const pageOf = new Map(labels.map((r) => [r.id, r.page]));

const count = (id, label, value, n) => ({ id, label, value, unit: "count", ...(n ? { n } : {}) });
const byTopic = Object.entries(tutor.sampleByTopic ?? {});

const spec = parseReportSpec({
  id: "step-tutor",
  title: "Step Tutor: does it contradict the step?",
  question: "Does an AI tutor contradict the algorithm step it explains?",
  subject: { name: "DSA Visualizer Step Tutor", url: SITE },
  model: tutor.model,
  headline: {
    id: "contradiction-rate",
    label: "Contradictions in labelled steps",
    from: { scorer: "owner-label", measure: "fail-rate" },
    direction: "lower-is-better",
    threshold: 0.03,
  },
  verdicts: { pass: "correct", fail: "contradiction" },
  failures: 5,
  examples: 3,
  metrics: [
    count("steps-explained", "Steps explained", tutor.coverage.explained, tutor.coverage.steps),
    count("algorithms", "Algorithms covered", tutor.coverage.algorithms),
    count("topics", "Topics covered", tutor.coverage.topics),
    count(
      "held-back",
      "Answers held back by the mechanical check",
      tutor.grounding.rejected,
      tutor.grounding.requests,
    ),
    {
      id: "precompute-cost",
      label: "Cost to write every explanation",
      value: tutor.costUsd,
      unit: "usd",
    },
  ],
  tables: byTopic.length
    ? [
        {
          id: "sample-by-topic",
          title: "Labelled sample by topic",
          caption: "Steps in the fixed, stratified sample",
          columns: [{ id: "steps", label: "Steps", unit: "count" }],
          rows: byTopic.map(([topic, n]) => ({ label: topic, values: { steps: n } })),
        },
      ]
    : [],
  method: [
    `Every step of every default-input run (${tutor.coverage.steps} steps, ${tutor.coverage.algorithms} algorithms) was explained in advance by ${tutor.model} through the batch API, from the step's own facts only.`,
    "A mechanical check held back any answer that was not two sentences, ran over 50 words, or used a number not in the step's facts; those steps show no explanation rather than a doubtful one.",
    "100 steps were drawn with a fixed seed, round-robin across the topics, and the owner labelled each explanation against the step on screen: a contradiction is any claim that is false for that step.",
    "The contradiction rate is reported with a 95% Wilson interval against the 3% launch bar.",
  ],
  caveats: [
    "One labeller; a second labeller on part of the sample would measure agreement.",
    "100 steps cannot tell 2% from 4% with confidence; the interval says how much the number holds.",
    "Default inputs only: the Tutor serves no explanations for custom inputs.",
  ],
  receipts: [
    { label: "Labels: evals/step-tutor/labels.jsonl (labelling guide: docs/evals/step-tutor.md)" },
    { label: "Coverage and cost: evals/step-tutor/report.json" },
  ],
});

const report = toEvalReport(run, spec);
// Link each example to the live step (ids aren't paths, so the spec's template can't).
for (const e of [...report.failures, ...report.examples]) {
  const page = pageOf.get(e.id);
  if (page) e.url = `${SITE}${page}`;
}
writeFileSync(new URL("eval-report.json", evals), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(
  `step-tutor report: ${(report.headline.value * 100).toFixed(1)}% contradictions, ` +
    `95% CI ${report.headline.ci95?.map((x) => (x * 100).toFixed(1)).join("–")}%, ` +
    `bar 3% → evals/step-tutor/eval-report.json\n`,
);
