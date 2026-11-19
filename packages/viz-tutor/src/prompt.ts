/**
 * The Step Tutor's grounding: everything the model may say about a step comes from the JSON
 * built here, and the grounding check (check.ts) holds the answer to the same facts.
 */
import type { Json, Step, Trace } from "@shivumat/viz-core";

export const SYSTEM_PROMPT = `You explain one step of an algorithm animation to someone watching it. You get the exact data for that step as JSON: the algorithm, the line of code running, what the step does, its variables, its highlights and the state on screen.

Write exactly two sentences, at most 45 words in total, in plain text (no markdown, lists or code formatting).
- Sentence one: what happens in this step, in terms of the values on screen.
- Sentence two: why the algorithm does this here: the goal, rule or invariant it serves.

Use only facts in the step data. Every number, index, value, variable name and line number you mention must appear in it. Do not describe later steps, and do not read the code back. If the data does not show why, say what the step guarantees instead.`;

/** A compact description of what is on screen, by state shape. */
function stateSummary(state: Json): Json {
  if (state && typeof state === "object" && !Array.isArray(state)) {
    const s = state as Record<string, Json>;
    if (Array.isArray(s["array"])) {
      return {
        kind: "array",
        values: s["array"],
        ...(s["window"] !== undefined ? { active_range: s["window"] } : {}),
      };
    }
    if (Array.isArray(s["nodes"])) {
      const nodes = s["nodes"] as { id: string; label: string; shape?: string }[];
      return {
        kind: "structure",
        description: (s["alt"] as string | undefined) ?? "",
        labels: nodes.filter((n) => n.label !== "").map((n) => `${n.id}=${n.label}`),
      };
    }
    if (s["chart"] && typeof s["chart"] === "object") {
      const c = s["chart"] as { n: number; series: { label: string; values: number[] }[] };
      return {
        kind: "chart",
        n: c.n,
        values_at_n: Object.fromEntries(c.series.map((x) => [x.label, x.values[c.n - 1] ?? null])),
      };
    }
  }
  return state;
}

/** The facts for step `index` of `trace`: the user message the tutor answers from. */
export function stepFacts(trace: Trace, index: number): Record<string, Json> {
  const step = trace.steps[index] as Step;
  const prev = index > 0 ? (trace.steps[index - 1] as Step) : undefined;
  const changed = Object.keys(step.vars).filter(
    (k) => !prev || JSON.stringify(prev.vars[k]) !== JSON.stringify(step.vars[k]),
  );
  return {
    algorithm: trace.algorithm.title,
    complexity: trace.algorithm.complexity,
    step: `${index + 1} of ${trace.steps.length}`,
    code_line: {
      number: step.line,
      text: step.line === null ? "" : (trace.algorithm.code.lines[step.line - 1] ?? ""),
    },
    what_happens: step.narration,
    previous_step: prev?.narration ?? null,
    variables: step.vars,
    changed_variables: changed,
    counters: step.counters,
    highlights: step.highlights.map((h) => ({
      target: h.target,
      state: h.state,
      ...(h.label ? { label: h.label } : {}),
    })),
    on_screen: stateSummary(step.state),
  };
}

export function userPrompt(trace: Trace, index: number): string {
  return JSON.stringify(stepFacts(trace, index), null, 1);
}

/** FNV-1a over every narration: a cheap fingerprint that changes when a trace changes. */
export function traceFingerprint(trace: Trace): string {
  let h = 0x811c9dc5;
  for (const step of trace.steps) {
    for (let i = 0; i < step.narration.length; i++) {
      h ^= step.narration.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= 0x0a;
    h = Math.imul(h, 0x01000193);
  }
  return `${trace.steps.length}-${(h >>> 0).toString(16).padStart(8, "0")}`;
}

/** What the Visualizer loads: one explanation per step of a default-input trace. */
export interface TutorFile {
  version: 1;
  topic: string;
  algorithm: string;
  /** traceFingerprint of the trace these explanations were written for. */
  fingerprint: string;
  model: string;
  generatedAt: string;
  /** null where generation failed or the grounding check rejected the answer. */
  explanations: (string | null)[];
}

/** Batch custom_id: letters, digits, _ and - only, at most 64 characters. */
export const customId = (topic: string, algorithm: string, index: number) =>
  `${topic}__${algorithm}__${index}`;

export function parseCustomId(id: string): { topic: string; algorithm: string; index: number } {
  const [topic = "", algorithm = "", index = "0"] = id.split("__");
  return { topic, algorithm, index: Number(index) };
}
