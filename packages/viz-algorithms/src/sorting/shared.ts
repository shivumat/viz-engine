import type { Highlight, VizState } from "@shivumat/viz-core";

/** The state every array algorithm draws: one array. */
// A type alias, not an interface: interfaces don't satisfy viz-core's `Json` index signature.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type ArrayState = { array: number[] };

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
