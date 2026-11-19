import type { Algorithm, Json, SceneState, Trace } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bstInsert, queue, reverseList, stack } from "../index.js";

const RUNS = { numRuns: 500 };

function trace<I extends Json>(algo: Algorithm<I, SceneState>, input: I): Trace<SceneState> {
  return {
    version: 1,
    algorithm: algo.meta,
    input,
    steps: [...algo.run(input)].map((s, index) => ({ index, ...s })),
  };
}

/** Every step is schema-valid and every highlight points at a node in that step. */
function wellFormed(t: Trace<SceneState>) {
  expect(() => parseTrace(t)).not.toThrow();
  for (const step of t.steps) {
    const ids = new Set(step.state.nodes.map((n) => n.id));
    for (const h of step.highlights) expect(ids.has(h.target.replace(/^node\./, ""))).toBe(true);
    for (const e of step.state.edges) expect(ids.has(e.from) && ids.has(e.to)).toBe(true);
  }
}

const value = fc.integer({ min: -99, max: 99 }).map(String);
const stackOps = fc.array(fc.oneof(value, value, fc.constant("pop"), fc.constant("peek")), {
  maxLength: 20,
});
const queueOps = fc.array(fc.oneof(value, value, fc.constant("dequeue"), fc.constant("peek")), {
  maxLength: 20,
});

describe("stack", () => {
  it("ends holding what a reference array holds after the same operations", () => {
    fc.assert(
      fc.property(stackOps, (ops) => {
        const t = trace(stack, { ops });
        wellFormed(t);
        const ref: string[] = [];
        for (const op of ops)
          if (op === "pop") ref.pop();
          else if (op !== "peek") ref.push(op);
        const last = t.steps.at(-1)?.state.nodes ?? [];
        // Bottom of the stack is y = 0; higher items have smaller y.
        expect([...last].sort((a, b) => b.y - a.y).map((n) => n.label)).toEqual(ref);
      }),
      RUNS,
    );
  });
});

describe("queue", () => {
  it("ends holding what a reference array holds after the same operations", () => {
    fc.assert(
      fc.property(queueOps, (ops) => {
        const t = trace(queue, { ops });
        wellFormed(t);
        const ref: string[] = [];
        for (const op of ops)
          if (op === "dequeue") ref.shift();
          else if (op !== "peek") ref.push(op);
        const last = t.steps.at(-1)?.state.nodes ?? [];
        expect([...last].sort((a, b) => a.x - b.x).map((n) => n.label)).toEqual(ref);
      }),
      RUNS,
    );
  });
});

describe("reverse a linked list", () => {
  it("leaves every node pointing at its left neighbour, with exactly n pointer updates", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -99, max: 99 }), { minLength: 1, maxLength: 12 }),
        (values) => {
          const t = trace(reverseList, values);
          wellFormed(t);
          const last = t.steps.at(-1);
          for (let i = 0; i < values.length; i++) {
            const target = last?.state.edges.find((e) => e.from === `n${i}`)?.to;
            expect(target).toBe(i === 0 ? "nullL" : `n${i - 1}`);
          }
          expect(last?.counters["pointer updates"]).toBe(values.length);
        },
      ),
      RUNS,
    );
  });
});

describe("binary search tree insert", () => {
  it("reads back in sorted order, with n − 1 edges and at most n(n−1)/2 comparisons", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -99, max: 99 }), { maxLength: 14 }), (values) => {
        const t = trace(bstInsert, values);
        wellFormed(t);
        const last = t.steps.at(-1)?.state;
        const inOrder = [...(last?.nodes ?? [])]
          .sort((a, b) => a.x - b.x)
          .map((n) => Number(n.label));
        expect(inOrder).toEqual([...values].sort((a, b) => a - b));
        expect(last?.edges.length).toBe(Math.max(0, values.length - 1));
        const n = values.length;
        expect(t.steps.at(-1)?.counters["comparisons"] ?? 0).toBeLessThanOrEqual((n * (n - 1)) / 2);
      }),
      RUNS,
    );
  });
});
