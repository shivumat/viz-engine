/**
 * The viz-core contract: what an algorithm yields, what a recorded trace holds, and what
 * views, the Step Tutor, embeds and the Copilot replay read. viz-core owns it (producer-owned
 * contracts); runtime validation lives in the separate `@shivumat/viz-core/schema` entry so
 * the engine itself ships without a validation library.
 */

/** Visual states, matching the six encodings in @shivumat/tokens (`data-viz="<state>"`). */
export type VizState = "active" | "compare" | "change" | "done" | "fail" | "evidence";

/** JSON values, so every trace can be serialised, shared and replayed. */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** A scalar shown in the variables panel. */
export type VarValue = string | number | boolean | null;

/**
 * Marks one element in a step. `target` addresses into the step's `state`:
 * `array[3]`, `grid[2][5]`, `tree.left`, `graph.n7`, or a whole structure (`stack`).
 */
export interface Highlight {
  target: string;
  state: VizState;
  /** Short label drawn beside the element, e.g. a pointer name ("lo", "mid"). */
  label?: string | undefined;
}

/** A multiple-choice question asked before this step is revealed (predict mode). */
export interface Predict {
  question: string;
  /** Two to four choices. */
  choices: string[];
  /** Index into `choices`. */
  answer: number;
  explanation?: string | undefined;
}

/**
 * What the algorithm did to reach this step from the previous one, in its own vocabulary
 * ("compare", "swap", "relax", "siftUp"). Views map verbs to motion (D47); a view that doesn't
 * know a verb falls back to its default transition. Generators must keep it true to the state:
 * producers test that a "swap" really swapped those two targets.
 */
export interface StepAction {
  /** kebab-case verb from the algorithm family's vocabulary. */
  verb: string;
  /** What it acted on, addressed like `Highlight.target`: `array[3]`, `graph.n7`. */
  targets: string[];
  /** Small facts a view may show: the two compared values, the value written, an outcome. */
  detail?: Record<string, Json> | undefined;
}

/** One frame of an algorithm run. Immutable once recorded. */
export interface Step<S extends Json = Json> {
  /** Position in the trace, from 0 with no gaps. */
  index: number;
  /** 1-based line in the algorithm's code that this step executes, or null for a setup or summary step. */
  line: number | null;
  /** One plain sentence for screen readers; also what grounds the Step Tutor. */
  narration: string;
  /** Snapshot of the data structures, as drawn by the primitives. */
  state: S;
  /** Variables panel. */
  vars: Record<string, VarValue>;
  highlights: Highlight[];
  /** Running cost counters (comparisons, swaps, reads...). Never decrease. */
  counters: Record<string, number>;
  predict?: Predict | undefined;
  /** What the algorithm did to get here. Optional: steps without it use the default transition. */
  action?: StepAction | undefined;
}

/** What an algorithm generator yields; the recorder assigns `index`. */
export type StepYield<S extends Json = Json> = Omit<Step<S>, "index">;

/** An algorithm: metadata plus a pure generator from input to steps. */
export interface AlgorithmMeta {
  /** kebab-case, unique within its topic, used in share URLs (`/{topic}/{id}`). */
  id: string;
  /** One of the 16 DSA topics, kebab-case (e.g. "sorting", "binary-search"). */
  topic: string;
  title: string;
  complexity: { time: string; space: string };
  code: { language: "ts" | "python"; lines: string[] };
}

export interface Algorithm<I extends Json = Json, S extends Json = Json> {
  meta: AlgorithmMeta;
  /** Pure and deterministic: the same input always yields the same steps. */
  run: (input: I) => Generator<StepYield<S>, void, undefined>;
}

/** A recorded run in its interchange form: every step in full, no deltas. */
export interface Trace<S extends Json = Json> {
  version: 1;
  algorithm: AlgorithmMeta;
  input: Json;
  steps: Step<S>[];
}
