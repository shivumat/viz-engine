import type { Algorithm, Json, Trace } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  heapSort,
  integerSqrt,
  maxArea,
  maxWindowSum,
  nextGreater,
  quickSort,
  rotatedSearch,
  selectionSort,
} from "./index.js";

const RUNS = { numRuns: 600 };
function trace<I extends Json, S extends Json>(algo: Algorithm<I, S>, input: I): Trace<S> {
  return {
    version: 1,
    algorithm: algo.meta,
    input,
    steps: [...algo.run(input)].map((s, index) => ({ index, ...s })),
  };
}
const ints = fc.array(fc.integer({ min: -50, max: 50 }), { maxLength: 18 });

describe.each([selectionSort, quickSort, heapSort])("$meta.title", (algo) => {
  it("ends equal to the reference sort and stays schema-valid", () => {
    fc.assert(
      fc.property(ints, (input) => {
        const t = trace(algo, input);
        expect(() => parseTrace(t)).not.toThrow();
        expect(t.steps.at(-1)?.state.array).toEqual([...input].sort((a, b) => a - b));
      }),
      RUNS,
    );
  });
});

describe("sliding window and two pointers", () => {
  it("max window sum matches brute force", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -20, max: 20 }), { minLength: 1, maxLength: 16 }),
        fc.integer({ min: 1, max: 16 }),
        (array, k) => {
          const t = trace(maxWindowSum, { array, k });
          expect(() => parseTrace(t)).not.toThrow();
          const size = Math.min(k, array.length);
          let best = -Infinity;
          for (let l = 0; l + size <= array.length; l++)
            best = Math.max(
              best,
              array.slice(l, l + size).reduce((s, v) => s + v, 0),
            );
          expect(t.steps.at(-1)?.vars["best"]).toBe(best);
        },
      ),
      RUNS,
    );
  });

  it("container with most water matches brute force", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 30 }), { minLength: 2, maxLength: 16 }),
        (h) => {
          const t = trace(maxArea, h);
          expect(() => parseTrace(t)).not.toThrow();
          let best = 0;
          for (let i = 0; i < h.length; i++)
            for (let j = i + 1; j < h.length; j++)
              best = Math.max(best, Math.min(h[i] ?? 0, h[j] ?? 0) * (j - i));
          expect(t.steps.at(-1)?.vars["best"]).toBe(best);
        },
      ),
      RUNS,
    );
  });
});

describe("binary search variants", () => {
  it("rotated search finds what indexOf finds", () => {
    const rotated = fc
      .tuple(
        fc.uniqueArray(fc.integer({ min: -50, max: 50 }), { minLength: 1, maxLength: 16 }),
        fc.nat(),
      )
      .map(([v, r]) => {
        const s = [...v].sort((a, b) => a - b);
        const k = r % s.length;
        return [...s.slice(k), ...s.slice(0, k)];
      });
    fc.assert(
      fc.property(rotated, fc.integer({ min: -55, max: 55 }), (array, target) => {
        const t = trace(rotatedSearch, { array, target });
        expect(() => parseTrace(t)).not.toThrow();
        const last = t.steps.at(-1);
        const idx = array.indexOf(target);
        if (idx === -1) expect(last?.narration).toMatch(/not in the array/);
        else expect(last?.vars["mid"]).toBe(idx);
      }),
      RUNS,
    );
  });

  it("integer square root matches Math.floor(Math.sqrt(x))", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2000 }), (x) => {
        const t = trace(integerSqrt, x);
        expect(() => parseTrace(t)).not.toThrow();
        expect(t.steps.at(-1)?.vars["ans"]).toBe(Math.floor(Math.sqrt(x)));
      }),
      RUNS,
    );
  });
});

describe("monotonic stack", () => {
  it("next greater element matches brute force, each index pushed and popped at most once", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 30 }), { minLength: 1, maxLength: 14 }),
        (a) => {
          const t = trace(nextGreater, a);
          expect(() => parseTrace(t)).not.toThrow();
          const expected = a.map((v, i) => a.slice(i + 1).find((w) => w > v) ?? -1);
          const answers = t.steps
            .at(-1)
            ?.state.nodes.filter((n) => /^r\d+$/.test(n.id))
            .map((n) => Number(n.label));
          expect(answers).toEqual(expected);
          expect(t.steps.at(-1)?.counters["pushes"]).toBe(a.length);
          expect(t.steps.at(-1)?.counters["pops"] ?? 0).toBeLessThanOrEqual(a.length);
        },
      ),
      RUNS,
    );
  });
});
