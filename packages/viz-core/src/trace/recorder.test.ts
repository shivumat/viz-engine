import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseTrace } from "../schema.js";
import type { Algorithm, Json, StepYield } from "../types.js";
import { apply, diff } from "./patch.js";
import { recordTrace, TraceTooLongError } from "./recorder.js";

/** A plain bubble sort, one step per comparison and swap (viz-core can't import viz-algorithms). */
// A type alias, not an interface: interfaces do not satisfy the `Json` index signature.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
type ArrayState = { array: number[] };
const bubble: Algorithm<number[], ArrayState> = {
  meta: {
    id: "bubble-sort",
    topic: "sorting",
    title: "Bubble sort",
    complexity: { time: "O(n²)", space: "O(1)" },
    code: { language: "ts", lines: ["compare", "swap"] },
  },
  *run(input): Generator<StepYield<ArrayState>, void, undefined> {
    const a = [...input];
    let comparisons = 0;
    for (let i = 0; i < a.length - 1; i++) {
      for (let j = 0; j < a.length - 1 - i; j++) {
        comparisons++;
        yield {
          line: 1,
          narration: `Compare ${a[j]} and ${a[j + 1]}.`,
          state: { array: [...a] },
          vars: { i, j },
          highlights: [{ target: `array[${j}]`, state: "compare" }],
          counters: { comparisons },
        };
        if ((a[j] ?? 0) > (a[j + 1] ?? 0)) {
          [a[j], a[j + 1]] = [a[j + 1] ?? 0, a[j] ?? 0];
          yield {
            line: 2,
            narration: "Swap.",
            state: { array: [...a] },
            vars: { i, j },
            highlights: [{ target: `array[${j}]`, state: "change" }],
            counters: { comparisons },
          };
        }
      }
    }
  },
};

const naive = (input: number[]) => [...bubble.run(input)].map((s, index) => ({ index, ...s }));

describe("patch", () => {
  const json: fc.Arbitrary<Json> = fc.jsonValue() as fc.Arbitrary<Json>;
  it("apply(a, diff(a, b)) equals b for any JSON values", () => {
    fc.assert(
      fc.property(json, json, (a, b) => {
        expect(apply(a, diff(a, b))).toEqual(b);
      }),
      { numRuns: 10_000 },
    );
  });

  it("treats inherited names and __proto__ as ordinary keys", () => {
    const a = JSON.parse('{"valueOf":false,"__proto__":{"polluted":true},"keep":1}') as Json;
    const b = JSON.parse('{"__proto__":{"polluted":false},"keep":1}') as Json;
    const out = apply(a, diff(a, b)) as Record<string, unknown>;
    expect(out).toEqual(b);
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });

  it("shares unchanged subtrees with the base", () => {
    const a = { left: { big: [1, 2, 3] }, right: [1, 2, 3] };
    const b = { left: a.left, right: [1, 9, 3] };
    const out = apply(a, diff(a, b)) as typeof a;
    expect(out.left).toBe(a.left);
    expect(out.right).toEqual([1, 9, 3]);
  });
});

describe("recordTrace", () => {
  it("rebuilds every step exactly, in any access order, for any checkpoint interval", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -20, max: 20 }), { maxLength: 18 }),
        fc.integer({ min: 1, max: 20 }),
        fc.func(fc.integer()),
        (input, every, order) => {
          const expected = naive(input);
          const recorded = recordTrace(bubble, input, { checkpointEvery: every });
          expect(recorded.length).toBe(expected.length);
          const indices = expected.map((_, i) => i).sort((x, y) => order(x) - order(y));
          for (const i of indices) expect(recorded.getStep(i)).toEqual(expected[i]);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("exports a schema-valid interchange trace", () => {
    const trace = recordTrace(bubble, [4, 2, 3, 1]).toTrace();
    expect(() => parseTrace(trace)).not.toThrow();
    expect(trace.steps.at(-1)?.state.array).toEqual([1, 2, 3, 4]);
  });

  it("rejects out-of-range steps and runaway generators", () => {
    const recorded = recordTrace(bubble, [2, 1]);
    expect(() => recorded.getStep(recorded.length)).toThrow(RangeError);
    expect(() => recorded.getStep(-1)).toThrow(RangeError);
    expect(() => recordTrace(bubble, [5, 4, 3, 2, 1], { maxSteps: 5 })).toThrow(TraceTooLongError);
  });
});

/** Expose V8's gc for a fair heap measurement (the usual --expose-gc, set at runtime). */
function gcNow(): () => void {
  setFlagsFromString("--expose_gc");
  return runInNewContext("gc") as () => void;
}

describe("performance budget (plan: 100K steps < 150 MB, getStep p95 < 1 ms)", () => {
  const input = Array.from({ length: 450 }, (_, i) => (i * 7919) % 1000);

  it("records a 100,000+ step trace in under 150 MB", () => {
    const gc = gcNow();
    gc();
    const before = process.memoryUsage().heapUsed;
    const recorded = recordTrace(bubble, input);
    gc();
    const usedMb = (process.memoryUsage().heapUsed - before) / 1024 / 1024;
    expect(recorded.length).toBeGreaterThan(100_000);
    expect(usedMb).toBeLessThan(150);
    // Keep `recorded` alive until after the measurement.
    expect(recorded.getStep(0).index).toBe(0);
  });

  it("answers random getStep calls with p95 under 1 ms", () => {
    const recorded = recordTrace(bubble, input);
    const times: number[] = [];
    let seed = 1;
    for (let k = 0; k < 2_000; k++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const i = seed % recorded.length;
      const t0 = performance.now();
      recorded.getStep(i);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[Math.floor(times.length * 0.95)]).toBeLessThan(1);
  });
});
