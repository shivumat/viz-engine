import { readFileSync } from "node:fs";
import type { Algorithm, Trace } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bubbleSort, insertionSort, mergeSort, type ArrayState } from "../index.js";

/**
 * Test-only collector: runs a generator and numbers its steps. It is NOT the trace
 * recorder (deltas, checkpoints, getStep), which is hand-written in viz-core/src/trace.
 */
function collect(algo: Algorithm<number[], ArrayState>, input: number[]): Trace<ArrayState> {
  const steps = [...algo.run(input)].map((s, index) => ({ index, ...s }));
  return { version: 1, algorithm: algo.meta, input, steps };
}

const finalArray = (trace: Trace<ArrayState>) => trace.steps.at(-1)?.state.array;
const reference = (input: number[]) => [...input].sort((a, b) => a - b);
const inputs = fc.array(fc.integer({ min: -50, max: 50 }), { maxLength: 24 });
const RUNS = { numRuns: 1_000 };

/** Number of pairs i < j with a[i] > a[j]: exactly the swaps bubble sort makes. */
function inversions(a: number[]): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) if ((a[i] ?? 0) > (a[j] ?? 0)) n++;
  }
  return n;
}

describe.each([bubbleSort, insertionSort, mergeSort])("$meta.title", (algo) => {
  it("ends equal to the reference sort on 1,000 random inputs", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        expect(finalArray(collect(algo, input))).toEqual(reference(input));
      }),
      RUNS,
    );
  });

  it("produces a schema-valid trace (indices, lines, monotonic counters) on 1,000 inputs", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        expect(() => parseTrace(collect(algo, input))).not.toThrow();
      }),
      RUNS,
    );
  });

  it("is pure: same input, same steps, and the caller's array is untouched", () => {
    const input = [5, -1, 3, 3, 0];
    const copy = [...input];
    expect(collect(algo, input)).toEqual(collect(algo, input));
    expect(input).toEqual(copy);
  });

  it("handles empty and single-element input", () => {
    for (const input of [[], [7]]) {
      const trace = collect(algo, input);
      expect(finalArray(trace)).toEqual(input);
      expect(trace.steps.length).toBe(2);
    }
  });

  it("keeps narration within the 280-character limit on long inputs", () => {
    const long = Array.from({ length: 200 }, (_, i) => 200 - i);
    for (const step of algo.run(long)) expect(step.narration.length).toBeLessThanOrEqual(280);
  });
});

describe("cost counters match theory", () => {
  it("bubble sort: n(n−1)/2 comparisons and one swap per inversion", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const last = collect(bubbleSort, input).steps.at(-1);
        const n = input.length;
        expect(last?.counters).toEqual({
          comparisons: n < 2 ? 0 : (n * (n - 1)) / 2,
          swaps: inversions(input),
        });
      }),
      RUNS,
    );
  });

  it("insertion sort: one shift per inversion, plus one insert per element after the first", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const last = collect(insertionSort, input).steps.at(-1);
        expect(last?.counters["writes"]).toBe(inversions(input) + Math.max(0, input.length - 1));
      }),
      RUNS,
    );
  });

  it("merge sort: at most n⌈log₂ n⌉ comparisons and writes", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const n = input.length;
        const last = collect(mergeSort, input).steps.at(-1);
        const bound = n <= 1 ? 0 : n * Math.ceil(Math.log2(n));
        expect(last?.counters["comparisons"]).toBeLessThanOrEqual(bound);
        expect(last?.counters["writes"]).toBeLessThanOrEqual(bound);
      }),
      RUNS,
    );
  });
});

describe("golden fixture", () => {
  it("bubble sort on [3, 1, 2] reproduces viz-core's golden trace step for step", () => {
    const golden = parseTrace(
      JSON.parse(
        readFileSync(
          new URL("../../../viz-core/fixtures/bubble-sort.small.json", import.meta.url),
          "utf8",
        ),
      ),
    );
    // Predict questions are authored separately (the fixture's own, the generator's checked by
    // predict.test.ts), so both sides are compared without them.
    const withoutPredict = golden.steps.map(({ predict: _predict, ...rest }) => rest);
    const generated = collect(bubbleSort, [3, 1, 2]).steps.map(
      ({ predict: _predict, ...rest }) => rest,
    );
    expect(generated).toEqual(withoutPredict);
  });
});
