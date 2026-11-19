import type { Algorithm, Json, Trace } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { binarySearch, twoSum, type ArrayState } from "../index.js";

const sortedUnique = fc
  .uniqueArray(fc.integer({ min: -60, max: 60 }), { maxLength: 24 })
  .map((a) => a.sort((x, y) => x - y));
const RUNS = { numRuns: 1_000 };

function trace<I extends Json>(algo: Algorithm<I, ArrayState>, input: I): Trace<ArrayState> {
  return {
    version: 1,
    algorithm: algo.meta,
    input,
    steps: [...algo.run(input)].map((s, index) => ({ index, ...s })),
  };
}

describe("binary search", () => {
  it("finds exactly what indexOf finds, on 1,000 sorted arrays and targets", () => {
    fc.assert(
      fc.property(sortedUnique, fc.integer({ min: -70, max: 70 }), (array, target) => {
        const last = trace(binarySearch, { array, target }).steps.at(-1);
        const expected = array.indexOf(target);
        if (expected === -1) expect(last?.narration).toMatch(/not in the array/);
        else expect(last?.vars["mid"]).toBe(expected);
      }),
      RUNS,
    );
  });

  it("stays schema-valid and within 2⌈log₂(n+1)⌉ comparisons", () => {
    fc.assert(
      fc.property(sortedUnique, fc.integer({ min: -70, max: 70 }), (array, target) => {
        const t = trace(binarySearch, { array, target });
        expect(() => parseTrace(t)).not.toThrow();
        const used = t.steps.at(-1)?.counters["comparisons"] ?? 0;
        expect(used).toBeLessThanOrEqual(2 * Math.ceil(Math.log2(array.length + 1)));
      }),
      RUNS,
    );
  });

  it("only ever shrinks the window", () => {
    const steps = trace(binarySearch, { array: [1, 3, 5, 7, 9, 11, 13], target: 4 }).steps;
    const size = (w: [number, number] | undefined) => (w ? w[1] - w[0] : 0);
    for (let i = 1; i < steps.length; i++) {
      expect(size(steps[i]?.state.window)).toBeLessThanOrEqual(size(steps[i - 1]?.state.window));
    }
  });
});

describe("two sum (sorted)", () => {
  it("finds a pair exactly when one exists, on 1,000 inputs, within 2(n−1) comparisons", () => {
    fc.assert(
      fc.property(sortedUnique, fc.integer({ min: -120, max: 120 }), (array, target) => {
        const t = trace(twoSum, { array, target });
        expect(() => parseTrace(t)).not.toThrow();
        const exists = array.some((x, i) => array.some((y, j) => i < j && x + y === target));
        const last = t.steps.at(-1);
        if (exists) {
          const l = Number(last?.vars["l"]);
          const r = Number(last?.vars["r"]);
          expect((array[l] ?? 0) + (array[r] ?? 0)).toBe(target);
        } else {
          expect(last?.narration).toMatch(/no two values/);
        }
        expect(last?.counters["comparisons"] ?? 0).toBeLessThanOrEqual(
          Math.max(0, 2 * (array.length - 1)),
        );
      }),
      RUNS,
    );
  });
});
