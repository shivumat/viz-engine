/**
 * Predict-lite (D46): a question is asked before its step is revealed, so its answer must be
 * exactly what that step shows. Checked on random inputs for every algorithm that asks.
 */
import type { Json, Step, StepYield } from "@shivumat/viz-core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { gridBfs } from "./graphs/graphs.js";
import { binarySearch, insertionSort } from "./index.js";

const steps = <S extends Json>(gen: Iterable<StepYield<S>>): Step<S>[] =>
  [...gen].map((s, index) => ({ index, ...s }));

function wellFormed(step: Step): void {
  const p = step.predict;
  if (!p) return;
  expect(p.choices.length).toBeGreaterThanOrEqual(2);
  expect(p.choices.length).toBeLessThanOrEqual(4);
  expect(new Set(p.choices).size).toBe(p.choices.length);
  expect(p.answer).toBeGreaterThanOrEqual(0);
  expect(p.answer).toBeLessThan(p.choices.length);
}

describe("predict answers match the step they reveal", () => {
  it("binary search: the answer is the step's mid", () => {
    const input = fc
      .array(fc.integer({ min: 0, max: 60 }), { minLength: 1, maxLength: 16 })
      .chain((xs) => {
        const array = [...new Set(xs)].sort((a, b) => a - b);
        return fc.record({ array: fc.constant(array), target: fc.integer({ min: -2, max: 62 }) });
      });
    fc.assert(
      fc.property(input, (inp) => {
        let asked = 0;
        for (const step of steps(binarySearch.run(inp))) {
          wellFormed(step);
          if (!step.predict) continue;
          asked++;
          const mid = step.vars.mid as number;
          expect(step.predict.choices[step.predict.answer]).toBe(`Index ${mid}`);
          expect(step.predict.question).toContain(`lo is ${String(step.vars.lo)}`);
        }
        if (inp.array.length > 1) expect(asked).toBeGreaterThan(0);
      }),
      { numRuns: 300 },
    );
  });

  it("insertion sort: the answer names the step's verb, shift or insert", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 30 }), { maxLength: 12 }), (input) => {
        const all = steps(insertionSort.run(input));
        all.forEach((step, k) => {
          wellFormed(step);
          const p = step.predict;
          const verb = step.action?.verb;
          // Every decision after a compare is asked; nothing else is.
          expect(!!p).toBe(all[k - 1]?.action?.verb === "compare");
          if (!p) return;
          expect(p.choices[p.answer]).toMatch(verb === "shift" ? /^Shift / : /^Insert /);
          if (verb === "place")
            expect(p.choices[p.answer]).toContain(
              `index ${String(step.action?.targets[0]).replace(/\D/g, "")}`,
            );
        });
      }),
      { numRuns: 300 },
    );
  });

  it("grid BFS: the answer is the distance of the cell the step expands", () => {
    const cell = fc.constantFrom(".", ".", ".", "#");
    const grid = fc
      .record({ w: fc.integer({ min: 2, max: 7 }), h: fc.integer({ min: 2, max: 6 }) })
      .chain(({ w, h }) =>
        fc.array(fc.array(cell, { minLength: w, maxLength: w }), { minLength: h, maxLength: h }),
      )
      .map((g) => {
        const rows = g.map((r) => [...r]);
        (rows[0] as string[])[0] = "S";
        const last = rows[rows.length - 1] as string[];
        last[last.length - 1] = "E";
        return rows.map((r) => r.join(""));
      });
    fc.assert(
      fc.property(grid, (rows) => {
        let previous: number | null = null;
        for (const step of steps(gridBfs.run({ rows }))) {
          wellFormed(step);
          if (step.line !== 7) {
            expect(step.predict).toBeUndefined();
            continue;
          }
          const d = step.vars.distance as number;
          if (previous === null) expect(step.predict).toBeUndefined();
          else {
            const p = step.predict;
            expect(p).toBeDefined();
            expect(p?.choices[p.answer]).toMatch(new RegExp(`^${d} `));
            expect(d - previous).toBeGreaterThanOrEqual(0);
            expect(d - previous).toBeLessThanOrEqual(1);
          }
          previous = d;
        }
      }),
      { numRuns: 300 },
    );
  });
});
