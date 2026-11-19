/**
 * Trace recorder: runs an algorithm generator once and stores its steps compactly.
 *
 * - Every `checkpointEvery` steps the full state is kept (a checkpoint).
 * - Between checkpoints only a structural patch of `state` is kept (see patch.ts).
 * - The small per-step fields (vars, counters, highlights) are interned: when equal to
 *   the previous step's, the previous object is reused.
 *
 * getStep(i) rebuilds the state from the nearest checkpoint at or before i, at most
 * `checkpointEvery - 1` patches away, and keeps a cursor so sequential access (playing,
 * stepping) costs one patch per step. Design note: docs/notes/trace-recorder.md.
 */
import type { Algorithm, AlgorithmMeta, Json, Step, StepYield, Trace } from "../types.js";
import { apply, diff, type Patch } from "./patch.js";

export interface RecordOptions {
  /** Full state kept every N steps. Smaller = faster random access, more memory. Default 64. */
  checkpointEvery?: number;
  /** Guard against runaway generators. Default 1,000,000. */
  maxSteps?: number;
}

export interface RecordedTrace<S extends Json = Json> {
  readonly algorithm: AlgorithmMeta;
  readonly input: Json;
  readonly length: number;
  /** Step i, rebuilt. Treat it as immutable: unchanged parts are shared with other steps. */
  getStep(index: number): Step<S>;
  /** Every step in full, in the interchange format (for sharing, embeds, the Tutor). */
  toTrace(): Trace<S>;
}

export class TraceTooLongError extends Error {
  constructor(readonly limit: number) {
    super(
      `The algorithm produced more than ${limit} steps. Use a smaller input or raise maxSteps.`,
    );
    this.name = "TraceTooLongError";
  }
}

type Meta<S extends Json> = Omit<StepYield<S>, "state">;

function sameJson(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export function recordTrace<I extends Json, S extends Json>(
  algorithm: Algorithm<I, S>,
  input: I,
  options: RecordOptions = {},
): RecordedTrace<S> {
  const every = Math.max(1, Math.floor(options.checkpointEvery ?? 64));
  const maxSteps = options.maxSteps ?? 1_000_000;

  const metas: Meta<S>[] = [];
  const patches: (Patch | undefined)[] = [];
  const checkpoints: S[] = [];
  let previousState: S | undefined;
  let previousMeta: Meta<S> | undefined;

  for (const yielded of algorithm.run(input)) {
    const index = metas.length;
    if (index >= maxSteps) throw new TraceTooLongError(maxSteps);
    const { state, ...rest } = yielded;
    const meta: Meta<S> = {
      ...rest,
      vars: previousMeta && sameJson(previousMeta.vars, rest.vars) ? previousMeta.vars : rest.vars,
      counters:
        previousMeta && sameJson(previousMeta.counters, rest.counters)
          ? previousMeta.counters
          : rest.counters,
      highlights:
        previousMeta && sameJson(previousMeta.highlights, rest.highlights)
          ? previousMeta.highlights
          : rest.highlights,
    };
    metas.push(meta);
    if (index % every === 0) {
      checkpoints.push(state);
      patches.push(undefined);
    } else {
      patches.push(diff(previousState as Json, state));
    }
    previousState = state;
    previousMeta = meta;
  }

  const length = metas.length;
  // The last rebuilt state, so stepping forward applies one patch instead of many.
  let cursor: { index: number; state: S } | undefined;

  function stateAt(index: number): S {
    const block = Math.floor(index / every);
    const start = block * every;
    let from = start;
    let state = checkpoints[block] as S;
    if (cursor && cursor.index <= index && cursor.index >= start) {
      from = cursor.index;
      state = cursor.state;
    }
    for (let i = from + 1; i <= index; i++) state = apply(state, patches[i] as Patch) as S;
    cursor = { index, state };
    return state;
  }

  function getStep(index: number): Step<S> {
    if (!Number.isInteger(index) || index < 0 || index >= length) {
      throw new RangeError(`Step ${index} is out of range (0 to ${length - 1}).`);
    }
    const meta = metas[index] as Meta<S>;
    return { index, ...meta, state: stateAt(index) };
  }

  return {
    algorithm: algorithm.meta,
    input,
    length,
    getStep,
    toTrace: () => ({
      version: 1,
      algorithm: algorithm.meta,
      input,
      steps: Array.from({ length }, (_, i) => getStep(i)),
    }),
  };
}
