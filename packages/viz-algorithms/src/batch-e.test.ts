import type { Algorithm, Json, SceneState, StepYield } from "@shivumat/viz-core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  bigOGrowth,
  deque,
  dynamicArray,
  graphRepresentations,
  hashRehash,
  lruCache,
} from "./structures/more.js";

const RUNS = { numRuns: 200 };

function steps<I extends Json>(algo: Algorithm<I, SceneState>, input: I): StepYield<SceneState>[] {
  const out = [...algo.run(input)];
  for (const s of out) {
    const nodes = new Set(s.state.nodes.map((n) => n.id));
    const edges = new Set(s.state.edges.map((e) => e.id));
    expect(nodes.size, "unique node ids").toBe(s.state.nodes.length);
    for (const h of s.highlights) {
      const [kind, ...rest] = h.target.split(".");
      const id = rest.join(".");
      expect(kind === "edge" ? edges.has(id) : nodes.has(id), h.target).toBe(true);
    }
  }
  return out;
}

describe("batch E structures", () => {
  it("Big-O growth draws one step per n, ending at n", () => {
    const out = [...bigOGrowth.run(20)];
    expect(out).toHaveLength(20);
    expect(out.at(-1)?.state.chart.n).toBe(20);
    expect(out.at(-1)?.state.chart.series.map((s) => s.values.at(-1))).toEqual([
      1, 4.3, 20, 86.4, 400, 1048576,
    ]);
  });

  it("dynamic array holds what a plain array would, with fewer copies than pushes", () => {
    const op = fc.oneof(fc.integer({ min: -99, max: 99 }).map(String), fc.constant("pop"));
    fc.assert(
      fc.property(fc.array(op, { maxLength: 20 }), (ops) => {
        const out = steps(dynamicArray, { ops });
        const ref: string[] = [];
        for (const o of ops) {
          if (o === "pop") ref.pop();
          else ref.push(o);
        }
        const last = out.at(-1);
        expect(last?.vars["size"]).toBe(ref.length);
        const pushes = ops.filter((o) => o !== "pop").length;
        expect(last?.counters["copies"] ?? 0).toBeLessThan(Math.max(1, 2 * pushes));
        // The live slots, left to right, are the array.
        const cap = Number(last?.vars["capacity"]);
        const row = last?.state.nodes.filter((n) => !n.shape && n.id.startsWith("s")) ?? [];
        expect(row).toHaveLength(cap);
        expect(row.slice(0, ref.length).map((n) => n.label)).toEqual(ref);
      }),
      RUNS,
    );
  });

  it("LRU cache keeps the same order and hits as a reference", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 6 }), { maxLength: 16 }),
        fc.integer({ min: 1, max: 5 }),
        (keys, capacity) => {
          const out = steps(lruCache, { keys, capacity });
          const order: number[] = [];
          let hits = 0;
          for (const k of keys) {
            const at = order.indexOf(k);
            if (at >= 0) {
              hits++;
              order.splice(at, 1);
            } else if (order.length === capacity) order.pop();
            order.unshift(k);
          }
          const last = out.at(-1);
          expect(last?.counters["hits"]).toBe(hits);
          const list = last?.state.nodes
            .filter((n) => /^k\d+$/.test(n.id))
            .sort((a, b) => a.x - b.x);
          expect(list?.map((n) => Number(n.label))).toEqual(order);
        },
      ),
      RUNS,
    );
  });

  it("deque matches an array used from both ends (up to 8 items)", () => {
    const op = fc.oneof(
      fc.integer({ min: 0, max: 99 }).map((v) => `push ${v}`),
      fc.integer({ min: 0, max: 99 }).map((v) => `unshift ${v}`),
      fc.constant("pop"),
      fc.constant("shift"),
    );
    fc.assert(
      fc.property(fc.array(op, { maxLength: 24 }), (ops) => {
        const out = steps(deque, { ops });
        const ref: string[] = [];
        for (const o of ops) {
          const [name, v = ""] = o.split(" ");
          if (name === "push" && ref.length < 8) ref.push(v);
          else if (name === "unshift" && ref.length < 8) ref.unshift(v);
          else if (name === "pop") ref.pop();
          else if (name === "shift") ref.shift();
        }
        expect(out.at(-1)?.narration).toBe(`Done. Front to back: ${ref.join(", ") || "empty"}.`);
      }),
      RUNS,
    );
  });

  it("rehashing keeps the load at or under 75% and every key reachable by probing", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 99 }), { minLength: 1, maxLength: 12 }),
        (keys) => {
          const out = steps(hashRehash, keys);
          const last = out.at(-1);
          expect(last?.vars["count"]).toBe(keys.length);
          expect(Number(String(last?.vars["load"]).replace("%", ""))).toBeLessThanOrEqual(75);
          const tokens = last?.state.nodes.filter((n) => n.shape === "circle") ?? [];
          const m = last?.state.nodes.filter((n) => /^t\d+-\d+$/.test(n.id)).length ?? 0;
          const slotOf = new Map(tokens.map((t) => [Math.round(t.x / 0.95), Number(t.label)]));
          for (const key of keys) {
            let i = key % m;
            let guard = 0;
            while (slotOf.get(i) !== key && guard++ < m) {
              expect(slotOf.has(i)).toBe(true);
              i = (i + 1) % m;
            }
            expect(slotOf.get(i)).toBe(key);
          }
        },
      ),
      RUNS,
    );
  });

  it("adjacency list has two entries per edge; matrix is V²", () => {
    const out = steps(graphRepresentations, { edges: ["A-B", "B-C", "C-A", "C-D", "A-B"] });
    const last = out.at(-1);
    expect(last?.counters["list entries"]).toBe(8);
    expect(last?.counters["matrix cells"]).toBe(16);
    const ones = last?.state.nodes.filter((n) => n.id.startsWith("x") && n.label === "1");
    expect(ones).toHaveLength(8);
  });
});
