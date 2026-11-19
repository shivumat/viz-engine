/* eslint-disable no-console -- a command-line tool: its report is its output */
/**
 * Step Tutor precompute (decisions D9, D15): explanations for every step of every default
 * input, written ahead of time through the Message Batches API and published as static JSON.
 *
 *   pnpm tutor plan     [--only topic/id]   count steps and estimate cost (no API call)
 *   pnpm tutor submit   [--only topic/id] [--max-usd 10]   send a batch (needs ANTHROPIC_API_KEY)
 *   pnpm tutor collect  [--batch <id>]       fetch results, check them, write public/tutor/
 *   pnpm tutor fill                         ask directly for steps still missing (retries up to 3)
 *   pnpm tutor sample                        write the fixed 100-step eval sample
 *   pnpm tutor label                        local page for labelling the sample (localhost:4180)
 *   pnpm tutor score                         score the labelled sample (evals/step-tutor/labels.jsonl)
 *
 * Run after building the workspace packages (it imports their dist output).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Trace } from "@shivumat/viz-core";
import {
  checkExplanation,
  customId,
  parseCustomId,
  stepFacts,
  traceFingerprint,
  userPrompt,
  type TutorFile,
} from "@shivumat/viz-tutor";
import {
  collectBatch,
  DIRECT_PRICE,
  explainOne,
  createClient,
  estimateCost,
  submitBatch,
  TUTOR_MODEL,
  type TutorRequest,
} from "@shivumat/viz-tutor/batch";
import { CATALOG, type AlgorithmDef } from "../lib/catalog.ts";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const WORK = join(APP, ".tutor");
const PUBLIC = join(APP, "public", "tutor");
const EVALS = join(APP, "..", "..", "evals", "step-tutor");

const args = process.argv.slice(2);
const command = args[0] ?? "plan";
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const key = (d: AlgorithmDef) => `${d.meta.topic}/${d.meta.id}`;
const selected = (): AlgorithmDef[] => {
  const only = flag("only");
  const defs = only ? CATALOG.filter((d) => key(d) === only) : CATALOG;
  if (defs.length === 0) throw new Error(`No algorithm matches --only ${only}`);
  return defs;
};
const traceOf = (d: AlgorithmDef) => d.record(d.defaults) as unknown as Trace;

function requestsFor(defs: AlgorithmDef[]): TutorRequest[] {
  return defs.flatMap((d) => {
    const t = traceOf(d);
    return t.steps.map((_, i) => ({
      custom_id: customId(d.meta.topic, d.meta.id, i),
      user: userPrompt(t, i),
    }));
  });
}

const usd = (n: number) => `$${n.toFixed(2)}`;

async function plan() {
  const defs = selected();
  const requests = requestsFor(defs);
  const est = estimateCost(requests);
  const byTopic = new Map<string, number>();
  for (const r of requests) {
    const { topic } = parseCustomId(r.custom_id);
    byTopic.set(topic, (byTopic.get(topic) ?? 0) + 1);
  }
  console.log(`${defs.length} algorithms, ${requests.length} steps.`);
  for (const [t, n] of [...byTopic].sort((a, b) => b[1] - a[1]))
    console.log(`  ${t.padEnd(22)} ${n}`);
  console.log(
    `Estimate (${TUTOR_MODEL}, batch): ~${est.inputTokens.toLocaleString("en")} input and ~${est.outputTokens.toLocaleString("en")} output tokens, about ${usd(est.usd)}.`,
  );
  mkdirSync(WORK, { recursive: true });
  writeFileSync(join(WORK, "requests.json"), JSON.stringify(requests, null, 1));
}

async function submit() {
  if (!process.env["ANTHROPIC_API_KEY"]) {
    throw new Error("Set ANTHROPIC_API_KEY in your shell first (it is never read from a file).");
  }
  const defs = selected();
  const requests = requestsFor(defs);
  const est = estimateCost(requests);
  const cap = Number(flag("max-usd") ?? 10);
  if (est.usd > cap) {
    throw new Error(
      `Estimated ${usd(est.usd)} is over the ${usd(cap)} cap; pass --max-usd to raise it.`,
    );
  }
  const batch = await submitBatch(createClient(), requests);
  mkdirSync(WORK, { recursive: true });
  const record = {
    id: batch.id,
    submittedAt: new Date().toISOString(),
    requests: requests.length,
    estimateUsd: est.usd,
    fingerprints: Object.fromEntries(defs.map((d) => [key(d), traceFingerprint(traceOf(d))])),
  };
  writeFileSync(join(WORK, `batch-${batch.id}.json`), JSON.stringify(record, null, 1));
  writeFileSync(join(WORK, "latest"), batch.id);
  console.log(
    `Submitted ${batch.id}: ${requests.length} requests, about ${usd(est.usd)}. Run "pnpm tutor collect" later.`,
  );
}

async function collect() {
  const id = flag("batch") ?? readFileSync(join(WORK, "latest"), "utf8").trim();
  const record = JSON.parse(readFileSync(join(WORK, `batch-${id}.json`), "utf8")) as {
    fingerprints: Record<string, string>;
  };
  const result = await collectBatch(createClient(), id);
  if (!result.outcomes) {
    console.log(`Batch ${id} is ${result.status}:`, result.counts);
    return;
  }
  const byAlgo = new Map<string, NonNullable<typeof result.outcomes>>();
  for (const o of result.outcomes) {
    const { topic, algorithm } = parseCustomId(o.custom_id);
    const k = `${topic}/${algorithm}`;
    byAlgo.set(k, [...(byAlgo.get(k) ?? []), o]);
  }
  const rejects: { id: string; text: string | null; issues: unknown[] }[] = [];
  let accepted = 0;
  let rejected = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  const reasons = new Map<string, number>();
  for (const [k, outcomes] of byAlgo) {
    const def = CATALOG.find((d) => key(d) === k);
    if (!def) continue;
    const trace = traceOf(def);
    const fingerprint = traceFingerprint(trace);
    if (record.fingerprints[k] !== fingerprint) {
      console.log(`Skipping ${k}: the algorithm changed since the batch was sent.`);
      continue;
    }
    const file = join(PUBLIC, `${k}.json`);
    const previous = existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as TutorFile)
      : undefined;
    const explanations: (string | null)[] =
      previous?.fingerprint === fingerprint
        ? [...previous.explanations]
        : trace.steps.map(() => null);
    for (const o of outcomes) {
      inputTokens += o.inputTokens;
      outputTokens += o.outputTokens;
      const { index } = parseCustomId(o.custom_id);
      const issues = o.text
        ? checkExplanation(o.text, userPrompt(trace, index))
        : [{ kind: o.error ?? "empty" }];
      if (o.text && issues.length === 0) {
        explanations[index] = o.text;
        accepted++;
      } else {
        rejected++;
        rejects.push({ id: o.custom_id, text: o.text, issues });
        for (const i of issues) reasons.set(i.kind, (reasons.get(i.kind) ?? 0) + 1);
      }
    }
    const out: TutorFile = {
      version: 1,
      topic: def.meta.topic,
      algorithm: def.meta.id,
      fingerprint,
      model: TUTOR_MODEL,
      generatedAt: new Date().toISOString(),
      explanations,
    };
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
  }
  writeFileSync(join(WORK, "rejected.jsonl"), rejects.map((r) => JSON.stringify(r)).join("\n"));
  const cost = (inputTokens * 1 + outputTokens * 5) / 1e6;
  console.log(`Accepted ${accepted}, rejected ${rejected} by the grounding check.`);
  for (const [r, n] of reasons) console.log(`  ${r}: ${n}`);
  console.log(
    `Tokens: ${inputTokens.toLocaleString("en")} in, ${outputTokens.toLocaleString("en")} out; about ${usd(cost)}.`,
  );
}

/** Seeded so the sample never changes between runs (mulberry32). */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function sample() {
  const rand = rng(2027);
  const byTopic = new Map<string, { def: AlgorithmDef; index: number }[]>();
  for (const def of CATALOG) {
    const n = traceOf(def).steps.length;
    for (let i = 0; i < n; i++) {
      byTopic.set(def.meta.topic, [...(byTopic.get(def.meta.topic) ?? []), { def, index: i }]);
    }
  }
  for (const list of byTopic.values()) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j] as (typeof list)[number], list[i] as (typeof list)[number]];
    }
  }
  // Round-robin over topics: stratified, so every topic is in the sample.
  const picked: { def: AlgorithmDef; index: number }[] = [];
  const topics = [...byTopic.keys()].sort();
  for (let round = 0; picked.length < 100; round++) {
    for (const t of topics) {
      const item = byTopic.get(t)?.[round];
      if (item && picked.length < 100) picked.push(item);
    }
  }
  const rows = picked.map(({ def, index }) => {
    const trace = traceOf(def);
    const file = join(PUBLIC, `${key(def)}.json`);
    const tutor = existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as TutorFile)
      : undefined;
    return {
      id: customId(def.meta.topic, def.meta.id, index),
      page: `/${key(def)}?step=${index + 1}`,
      facts: stepFacts(trace, index),
      explanation:
        tutor?.fingerprint === traceFingerprint(trace) ? (tutor.explanations[index] ?? null) : null,
      label: { contradiction: null, kind: null, notes: "" },
    };
  });
  mkdirSync(EVALS, { recursive: true });
  writeFileSync(join(EVALS, "sample.jsonl"), `${rows.map((r) => JSON.stringify(r)).join("\n")}\n`);
  const missing = rows.filter((r) => r.explanation === null).length;
  console.log(
    `Wrote ${rows.length} steps across ${topics.length} topics to evals/step-tutor/sample.jsonl.`,
  );
  if (missing)
    console.log(
      `${missing} have no explanation yet: run submit and collect first, then sample again.`,
    );
}

/** Wilson 95% interval for k contradictions in n labelled steps. */
function wilson(k: number, n: number) {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}

async function score() {
  const rows = readFileSync(join(EVALS, "labels.jsonl"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map(
      (l) =>
        JSON.parse(l) as {
          id: string;
          label: { contradiction: boolean | null; kind: string | null };
        },
    );
  const labelled = rows.filter((r) => r.label.contradiction !== null);
  const bad = labelled.filter((r) => r.label.contradiction);
  const [lo, hi] = wilson(bad.length, labelled.length);
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  console.log(`${labelled.length} of ${rows.length} steps labelled.`);
  console.log(
    `Contradictions: ${bad.length} (${pct(bad.length / Math.max(1, labelled.length))}, 95% CI ${pct(lo ?? 0)}–${pct(hi ?? 0)}). Target: under 3%.`,
  );
  const kinds = new Map<string, number>();
  for (const r of bad)
    kinds.set(r.label.kind ?? "unspecified", (kinds.get(r.label.kind ?? "unspecified") ?? 0) + 1);
  for (const [k, n] of kinds) console.log(`  ${k}: ${n}`);
}

async function fill() {
  if (!process.env["ANTHROPIC_API_KEY"]) {
    throw new Error("Set ANTHROPIC_API_KEY in your shell first (it is never read from a file).");
  }
  const client = createClient();
  let filled = 0;
  let still = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  for (const def of selected()) {
    const file = join(PUBLIC, `${key(def)}.json`);
    if (!existsSync(file)) continue;
    const tutor = JSON.parse(readFileSync(file, "utf8")) as TutorFile;
    const trace = traceOf(def);
    if (tutor.fingerprint !== traceFingerprint(trace)) {
      console.log(`Skipping ${key(def)}: out of date, run a new batch for it.`);
      continue;
    }
    const missing = tutor.explanations.flatMap((e, i) => (e ? [] : [i]));
    for (const index of missing) {
      const user = userPrompt(trace, index);
      let done = false;
      for (let attempt = 1; attempt <= 3 && !done; attempt++) {
        const r = await explainOne(client, user);
        inputTokens += r.inputTokens;
        outputTokens += r.outputTokens;
        const issues = r.text ? checkExplanation(r.text, user) : [{ kind: "empty", detail: "" }];
        if (r.text && issues.length === 0) {
          tutor.explanations[index] = r.text;
          done = true;
          console.log(`${key(def)} step ${index + 1}: filled (attempt ${attempt}).`);
        } else {
          console.log(
            `${key(def)} step ${index + 1}: attempt ${attempt} rejected (${issues.map((i) => i.kind).join(", ")}).`,
          );
        }
      }
      if (done) filled++;
      else still++;
    }
    if (missing.length) {
      tutor.generatedAt = new Date().toISOString();
      writeFileSync(file, `${JSON.stringify(tutor, null, 1)}\n`);
    }
  }
  const cost =
    (inputTokens * DIRECT_PRICE.inputPerMTok + outputTokens * DIRECT_PRICE.outputPerMTok) / 1e6;
  console.log(`Filled ${filled}, still missing ${still}. About ${usd(cost)}.`);
}

/** Everything the published eval page shows, computed from committed files. */
async function report() {
  const LIVE = "https://visualizer-nine-alpha.vercel.app";
  const rows = readFileSync(join(EVALS, "labels.jsonl"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map(
      (l) =>
        JSON.parse(l) as {
          id: string;
          page: string;
          facts: Record<string, unknown>;
          explanation: string | null;
          label: { contradiction: boolean | null; kind: string | null; notes: string };
        },
    );
  const labelled = rows.filter((r) => r.label.contradiction !== null);
  const bad = labelled.filter((r) => r.label.contradiction);
  const [lo = 0, hi = 0] = wilson(bad.length, labelled.length);
  let steps = 0;
  let explained = 0;
  const topics = new Set<string>();
  for (const def of CATALOG) {
    const t = JSON.parse(readFileSync(join(PUBLIC, `${key(def)}.json`), "utf8")) as TutorFile;
    steps += t.explanations.length;
    explained += t.explanations.filter(Boolean).length;
    topics.add(def.meta.topic);
  }
  const runs = JSON.parse(readFileSync(join(EVALS, "runs.json"), "utf8")) as {
    runs: { kind: string; requests: number; rejected: Record<string, number>; usd: number }[];
  };
  const firstBatch = runs.runs.find((r) => r.kind === "batch");
  const byTopic = new Map<string, number>();
  for (const r of labelled) {
    const { topic } = parseCustomId(r.id);
    byTopic.set(topic, (byTopic.get(topic) ?? 0) + 1);
  }
  const kinds = new Map<string, number>();
  for (const r of bad) {
    const k = r.label.kind ?? "unspecified";
    kinds.set(k, (kinds.get(k) ?? 0) + 1);
  }
  // Three examples from different topics, in sample order, so the page shows real answers.
  const examples: typeof rows = [];
  for (const r of labelled) {
    if (examples.length === 3) break;
    const topic = parseCustomId(r.id).topic;
    if (r.explanation && !examples.some((e) => parseCustomId(e.id).topic === topic))
      examples.push(r);
  }
  const out = {
    generatedAt: new Date().toLocaleDateString("en-CA"),
    model: TUTOR_MODEL,
    bar: 0.03,
    labelled: labelled.length,
    contradictions: bad.length,
    rate: labelled.length ? bad.length / labelled.length : 0,
    interval: [lo, hi],
    kinds: Object.fromEntries(kinds),
    coverage: { steps, explained, algorithms: CATALOG.length, topics: topics.size },
    sampleByTopic: Object.fromEntries([...byTopic].sort()),
    grounding: firstBatch
      ? {
          requests: firstBatch.requests,
          rejected: Object.values(firstBatch.rejected).reduce((a, b) => a + b, 0),
          reasons: firstBatch.rejected,
        }
      : null,
    costUsd: Math.round(runs.runs.reduce((sum, r) => sum + r.usd, 0) * 100) / 100,
    examples: examples.map((r) => ({
      id: r.id,
      url: `${LIVE}${r.page}`,
      algorithm: r.facts["algorithm"],
      step: r.facts["step"],
      whatHappens: r.facts["what_happens"],
      explanation: r.explanation,
      verdict: r.label.contradiction ? "contradiction" : "correct",
    })),
  };
  writeFileSync(join(EVALS, "report.json"), `${JSON.stringify(out, null, 1)}\n`);
  console.log(
    `Wrote evals/step-tutor/report.json: ${bad.length}/${labelled.length} contradictions, coverage ${explained}/${steps}, cost $${out.costUsd}.`,
  );
}

async function label() {
  const { serveLabeller } = await import("./label.ts");
  serveLabeller();
}

const commands: Record<string, () => Promise<void>> = {
  plan,
  submit,
  collect,
  fill,
  sample,
  label,
  score,
  report,
};
const run = commands[command];
if (!run) {
  console.error(
    `Unknown command "${command}". Use plan, submit, collect, fill, sample, label, score or report.`,
  );
  process.exit(1);
}
await run();
