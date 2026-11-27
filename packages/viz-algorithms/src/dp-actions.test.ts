/**
 * DP `fill` actions are true to the table (D47 phase 5). The target cell shows the value, the
 * sources show the terms, and the value follows from the terms by the algorithm's own rule.
 */
import type { SceneState, StepYield } from "@shivumat/viz-core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { coinChange, fibTable, knapsack, lcs } from "./index.js";

const cell = (state: SceneState, target: string | undefined): number | null => {
  const label = state.nodes.find((n) => `node.${n.id}` === target)?.label;
  return label === undefined || label === "∞" || label === "" ? null : Number(label);
};

function fills(run: Iterable<StepYield<SceneState>>) {
  const out: { state: SceneState; targets: string[]; d: Record<string, unknown> }[] = [];
  for (const step of run) {
    if (step.action?.verb !== "fill") continue;
    const d = step.action.detail ?? {};
    const [target, ...sources] = step.action.targets;
    expect(cell(step.state, target)).toBe(d.value);
    sources.forEach((s, k) => expect(cell(step.state, s)).toBe((d.terms as unknown[])[k]));
    out.push({ state: step.state, targets: step.action.targets, d });
  }
  return out;
}

const n = (v: unknown) => v as number;

describe("DP fill actions", () => {
  it("fibonacci: each cell is the sum of the two before it", () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 20 }), (k) => {
        const fs = fills(fibTable.run(k));
        expect(fs).toHaveLength(k - 1);
        for (const { d } of fs) {
          const [a, b] = d.terms as number[];
          expect(d.value).toBe(n(a) + n(b));
        }
      }),
    );
  });

  it("coin change: a coin improves a cell only when its candidate is smaller", () => {
    const input = fc.record({
      coins: fc.uniqueArray(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 4 }),
      amount: fc.integer({ min: 1, max: 20 }),
    });
    fc.assert(
      fc.property(input, (inp) => {
        for (const { d } of fills(coinChange.run(inp))) {
          const [prev] = d.terms as (number | null)[];
          expect(d.candidate).toBe(prev === null || prev === undefined ? null : prev + 1);
          const cand = d.candidate === null ? Infinity : n(d.candidate);
          const before = d.before === null ? Infinity : n(d.before);
          expect(d.changed).toBe(cand < before);
          expect(d.value).toBe(Math.min(cand, before) === Infinity ? null : Math.min(cand, before));
        }
      }),
      { numRuns: 200 },
    );
  });

  it("LCS: a match extends the diagonal, otherwise the better of up and left", () => {
    const word = fc.string({
      unit: fc.constantFrom("A", "B", "C", "D"),
      minLength: 1,
      maxLength: 7,
    });
    fc.assert(
      fc.property(word, word, (a, b) => {
        const fs = fills(lcs.run({ a, b }));
        expect(fs).toHaveLength(a.length * b.length);
        for (const { d, targets } of fs) {
          const terms = d.terms as number[];
          if (d.rule === "diagonal") {
            expect(targets).toHaveLength(2);
            expect(d.value).toBe(n(terms[0]) + 1);
          } else expect(d.value).toBe(Math.max(...terms));
        }
      }),
      { numRuns: 200 },
    );
  });

  it("knapsack: the cell is the better of leaving the item and taking it", () => {
    const input = fc
      .array(fc.record({ w: fc.integer({ min: 1, max: 6 }), v: fc.integer({ min: 1, max: 20 }) }), {
        minLength: 1,
        maxLength: 4,
      })
      .chain((items) =>
        fc.record({
          weights: fc.constant(items.map((i) => i.w)),
          values: fc.constant(items.map((i) => i.v)),
          capacity: fc.integer({ min: 0, max: 10 }),
        }),
      );
    fc.assert(
      fc.property(input, (inp) => {
        for (const { d } of fills(knapsack.run(inp))) {
          const [leave, rest] = d.terms as number[];
          const take = rest === undefined ? null : rest + n(d.add);
          expect(d.candidate).toBe(take);
          expect(d.value).toBe(Math.max(n(leave), take ?? -1));
          expect(d.changed).toBe(take !== null && take > n(leave));
        }
      }),
      { numRuns: 200 },
    );
  });
});
