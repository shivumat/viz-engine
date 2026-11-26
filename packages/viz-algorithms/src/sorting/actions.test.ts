/**
 * Step actions are true to the trace (D47, docs/notes/visual-language.md). Views animate from
 * these verbs, so a verb that lies would animate a lie: every sort, 300 random inputs each.
 */
import type { Algorithm, Json } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  bubbleSort,
  heapSort,
  insertionSort,
  mergeSort,
  quickSort,
  selectionSort,
  type ArrayState,
} from "../index.js";
import { ARRAY_VERBS, MUTATING_VERBS, type ArrayVerb } from "./actions.js";

const SORTS: Algorithm<number[], ArrayState>[] = [
  bubbleSort,
  insertionSort,
  mergeSort,
  selectionSort,
  quickSort,
  heapSort,
];
const inputs = fc.array(fc.integer({ min: -20, max: 20 }), { maxLength: 14 });

const index = (target: string): number => {
  const m = /^array\[(\d+)\]$/.exec(target);
  if (!m) throw new Error(`not an array target: ${target}`);
  return Number(m[1]);
};
const num = (v: Json | undefined): number => {
  if (typeof v !== "number") throw new Error(`expected a number, got ${JSON.stringify(v)}`);
  return v;
};
const holds = (rel: Json | undefined, l: number, r: number) =>
  rel === "<" ? l < r : rel === "≤" ? l <= r : rel === ">" ? l > r : rel === "≥" ? l >= r : false;
/** `prev` with only the given slots replaced. */
const withSlots = (prev: number[], slots: Record<number, number>) =>
  prev.map((v, i) => (i in slots ? (slots[i] ?? v) : v));

function check(algo: Algorithm<number[], ArrayState>, input: number[]) {
  const steps = [...algo.run(input)];
  const sorted = [...input].sort((a, b) => a - b);
  steps.forEach((step, k) => {
    const action = step.action;
    if (!action) throw new Error(`step ${k} ("${step.narration}") has no action`);
    const verb = action.verb as ArrayVerb;
    expect(ARRAY_VERBS).toContain(verb);
    const cur = step.state.array;
    const prev = k === 0 ? input : (steps[k - 1]?.state.array ?? []);
    const idx = action.targets.map(index);
    for (const i of idx) expect(i).toBeLessThan(cur.length);
    const d = action.detail ?? {};

    if (!MUTATING_VERBS.has(verb))
      expect(cur, `${verb} at step ${k} changed the array`).toEqual(prev);
    switch (verb) {
      case "start":
        expect(k).toBe(0);
        break;
      case "finish":
        expect(k).toBe(steps.length - 1);
        expect(cur).toEqual(sorted);
        break;
      case "compare": {
        const left = num(d.left),
          right = num(d.right);
        expect(holds(d.relation, left, right), `${left} ${String(d.relation)} ${right}`).toBe(true);
        if (idx[0] !== undefined) expect(cur[idx[0]]).toBe(left);
        if (idx[1] !== undefined) expect(cur[idx[1]]).toBe(right);
        break;
      }
      case "swap": {
        const [i, j] = idx as [number, number];
        expect(cur).toEqual(withSlots(prev, { [i]: prev[j] ?? 0, [j]: prev[i] ?? 0 }));
        if (d.settles !== undefined) expect(cur[num(d.settles)]).toBe(sorted[num(d.settles)]);
        break;
      }
      case "settle":
        for (const i of idx) expect(cur[i], `settle ${i} at step ${k}`).toBe(sorted[i]);
        break;
      case "shift": {
        const [from, to] = idx as [number, number];
        expect(cur).toEqual(withSlots(prev, { [to]: prev[from] ?? 0 }));
        break;
      }
      case "place":
      case "write": {
        const [i] = idx as [number];
        expect(cur).toEqual(withSlots(prev, { [i]: num(d.value) }));
        break;
      }
      case "pick":
        expect(num(d.value)).toBe(cur[idx[0] ?? -1]);
        break;
      default:
        break; // split, merge, partition, candidate, milestone: only "array unchanged" applies
    }
  });
  return steps;
}

describe.each(SORTS)("$meta.title: step actions", (algo) => {
  it("names every step with a true action, on 300 random inputs", () => {
    fc.assert(
      fc.property(inputs, (input) => void check(algo, input)),
      { numRuns: 300 },
    );
  });

  it("starts with start, ends with finish, and the trace still validates", () => {
    for (const input of [[], [4], [3, 1, 2], [5, 5, 1, 5]]) {
      const steps = check(algo, input);
      expect(steps[0]?.action?.verb).toBe("start");
      expect(steps.at(-1)?.action?.verb).toBe("finish");
      expect(() =>
        parseTrace({
          version: 1,
          algorithm: algo.meta,
          input,
          steps: steps.map((s, index) => ({ index, ...s })),
        }),
      ).not.toThrow();
    }
  });
});
