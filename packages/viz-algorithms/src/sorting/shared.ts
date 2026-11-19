import type { Highlight, VizState } from "@shivumat/viz-core";

/** Two buffers being merged and how far each has been consumed (merge sort). */
// Type aliases, not interfaces: interfaces don't satisfy viz-core's `Json` index signature.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type Lanes = { left: number[]; right: number[]; i: number; j: number };

/**
 * The state every array algorithm draws: the array, optionally the window still in play
 * ([lo, hi], inclusive; everything outside is ruled out) and merge lanes.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type ArrayState = { array: number[]; window?: [number, number]; lanes?: Lanes };

/** Lists values for narration, cut short so a long input never breaks the 280-char limit. */
export function list(values: readonly number[], max = 12): string {
  const shown = values.slice(0, max).join(", ");
  return values.length > max ? `${shown}, … (${values.length} values)` : shown;
}

export function mark(indices: Iterable<number>, state: VizState, label?: string): Highlight[] {
  return [...indices].map((i) => ({ target: `array[${i}]`, state, ...(label ? { label } : {}) }));
}

export function range(from: number, toInclusive: number): number[] {
  return Array.from({ length: Math.max(0, toInclusive - from + 1) }, (_, k) => from + k);
}
