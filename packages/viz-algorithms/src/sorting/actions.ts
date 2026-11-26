/**
 * The array family's step vocabulary (D47). Each step a sorting generator yields names what it
 * did to reach that step; the views map these verbs to motion. `actions.test.ts` checks they
 * are true to the states: a `swap` really swapped those two values, and so on.
 */
import type { Json, StepAction } from "@shivumat/viz-core";

export const ARRAY_VERBS = [
  /** The first step: nothing has happened yet. */
  "start",
  /** Two values (or one value and a held key) were compared. Array unchanged. */
  "compare",
  /** Two slots traded values. `detail.settles`: an index that is now in its final place. */
  "swap",
  /** These indices now hold their final sorted values. Array unchanged. */
  "settle",
  /** A value was lifted out to be held (insertion sort's key). Array unchanged. */
  "pick",
  /** A value moved one slot: targets [from, to]. */
  "shift",
  /** The held value was put down at a slot. `detail.value`. */
  "place",
  /** A value was written into a slot from a buffer (merge). `detail.value`, `detail.from`. */
  "write",
  /** A range was split at `detail.mid` (recursion goes one level deeper). Array unchanged. */
  "split",
  /** Two sorted halves are about to be merged. Array unchanged. */
  "merge",
  /** A range is about to be partitioned around `detail.pivot`. Array unchanged. */
  "partition",
  /** A slot is taken as the current best (selection's minimum). Array unchanged. */
  "candidate",
  /** A phase boundary worth showing (a heap built). Array unchanged. */
  "milestone",
  /** The last step: the array is sorted. */
  "finish",
] as const;

export type ArrayVerb = (typeof ARRAY_VERBS)[number];

/** Verbs that change the array; every other verb leaves it exactly as it was. */
export const MUTATING_VERBS: ReadonlySet<ArrayVerb> = new Set(["swap", "shift", "place", "write"]);

/** The comparison a `compare` step reports: `left relation right`. */
export type Relation = "<" | "≤" | ">" | "≥";

/** Builds an action over array indices. */
export function act(
  verb: ArrayVerb,
  indices: readonly number[],
  detail?: Record<string, Json>,
): StepAction {
  return {
    verb,
    targets: indices.map((i) => `array[${i}]`),
    ...(detail ? { detail } : {}),
  };
}

/** A `compare` action carrying both values and the relation that held between them. */
export function compared(indices: readonly number[], left: number, right: number): StepAction {
  const relation: Relation = left > right ? ">" : left < right ? "<" : "≤";
  return act("compare", indices, { left, right, relation });
}
