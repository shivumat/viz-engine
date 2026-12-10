import type { Algorithm, Json, SceneState, Trace } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  bstDelete,
  bstLca,
  hashChaining,
  hashProbing,
  listCycle,
  listDelete,
  listInsertSorted,
  listMerge,
  heapTwins,
  minHeap,
  ringBuffer,
  traversal,
  trie,
} from "./index.js";
import { buildBst, type BinNode } from "./structures/common.js";

const RUNS = { numRuns: 300 };
function trace<I extends Json>(algo: Algorithm<I, SceneState>, input: I): Trace<SceneState> {
  return {
    version: 1,
    algorithm: algo.meta,
    input,
    steps: [...algo.run(input)].map((s, index) => ({ index, ...s })),
  };
}
function wellFormed(t: Trace<SceneState>) {
  expect(() => parseTrace(t)).not.toThrow();
  for (const step of t.steps) {
    const ids = new Set(step.state.nodes.map((n) => n.id));
    const edgeIds = new Set(step.state.edges.map((e) => `edge.${e.id}`));
    for (const h of step.highlights)
      expect(
        edgeIds.has(h.target) || ids.has(h.target.replace(/^node\./, "")),
        `${h.target} at step ${step.index}`,
      ).toBe(true);
    for (const e of step.state.edges) expect(ids.has(e.from) && ids.has(e.to)).toBe(true);
  }
}
const last = (t: Trace<SceneState>) => t.steps.at(-1)?.state ?? { nodes: [], edges: [] };
const small = fc.integer({ min: -40, max: 40 });
const uniq = (min: number, max: number) =>
  fc.uniqueArray(small, { minLength: min, maxLength: max });

describe("min-heap", () => {
  it("pairs every tree node with its array cell, both ways, and names the shared index", () => {
    const t = trace(minHeap, { ops: ["50", "20", "70", "10"] });
    const scene = last(t);
    const twins = heapTwins(scene);
    const values = scene.nodes.filter((n) => n.id.startsWith("arr-"));
    expect(values).toHaveLength(4);
    for (const cell of values) {
      const treeId = cell.id.slice("arr-".length);
      expect(twins.get(cell.id)?.twin).toBe(treeId);
      expect(twins.get(treeId)?.twin).toBe(cell.id);
      expect(twins.get(cell.id)?.name).toBe(`${cell.label} at array index ${cell.x}`);
      expect(twins.get(treeId)?.name).toBe(`${cell.label} in the tree, array index ${cell.x}`);
    }
    // Captions have no twin.
    expect(twins.has("tree")).toBe(false);
    expect(twins.size).toBe(8);
  });
  it("keeps the heap property and the right values after any pushes and pops", () => {
    const ops = fc.array(
      fc.oneof(small.map(String), small.map(String), fc.constant("pop"), fc.constant("peek")),
      { maxLength: 18 },
    );
    fc.assert(
      fc.property(ops, (o) => {
        const t = trace(minHeap, { ops: o });
        wellFormed(t);
        const ref: number[] = [];
        for (const op of o) {
          if (op === "pop") {
            if (ref.length) ref.splice(ref.indexOf(Math.min(...ref)), 1);
          } else if (op !== "peek") ref.push(Number(op));
        }
        const arr = last(t)
          .nodes.filter((n) => n.id.startsWith("arr-"))
          .sort((a, b) => a.x - b.x)
          .map((n) => Number(n.label));
        expect([...arr].sort((a, b) => a - b)).toEqual([...ref].sort((a, b) => a - b));
        arr.forEach((v, i) => {
          if (i > 0) expect(arr[(i - 1) >> 1]).toBeLessThanOrEqual(v);
        });
      }),
      RUNS,
    );
  });
});

describe("tree traversals", () => {
  const ref = (root: BinNode | undefined, order: string): number[] => {
    if (!root) return [];
    if (order === "level-order") {
      const out: number[] = [];
      const q = [root];
      while (q.length) {
        const n = q.shift();
        if (!n) break;
        out.push(n.value);
        if (n.left) q.push(n.left);
        if (n.right) q.push(n.right);
      }
      return out;
    }
    const l = ref(root.left, order);
    const r = ref(root.right, order);
    if (order === "pre-order") return [root.value, ...l, ...r];
    if (order === "post-order") return [...l, ...r, root.value];
    return [...l, root.value, ...r];
  };
  it.each(["in-order", "pre-order", "post-order", "level-order"] as const)(
    "%s matches a reference traversal",
    (order) => {
      fc.assert(
        fc.property(fc.array(small, { maxLength: 12 }), (values) => {
          const t = trace(traversal(order), values);
          wellFormed(t);
          const out = last(t)
            .nodes.filter((n) => n.id.startsWith("out-"))
            .sort((a, b) => a.x - b.x)
            .map((n) => Number(n.label));
          expect(out).toEqual(ref(buildBst(values), order));
        }),
        RUNS,
      );
    },
  );
});

describe("BST delete and LCA", () => {
  it("delete leaves the sorted values minus one occurrence of the key", () => {
    fc.assert(
      fc.property(
        fc.array(small, { minLength: 1, maxLength: 12 }),
        fc.nat(),
        fc.boolean(),
        (values, pick, present) => {
          const target = present ? (values[pick % values.length] ?? 0) : 99;
          const t = trace(bstDelete, { values, target });
          wellFormed(t);
          const expected = [...values];
          const at = expected.indexOf(target);
          if (at >= 0) expected.splice(at, 1);
          const inOrder = [...last(t).nodes].sort((a, b) => a.x - b.x).map((n) => Number(n.label));
          expect(inOrder).toEqual(expected.sort((a, b) => a - b));
        },
      ),
      RUNS,
    );
  });

  it("two-child delete captions both copies of the successor, so they differ without colour", () => {
    const t = trace(bstDelete, { values: [50, 30, 70, 20, 40, 60, 80, 65], target: 50 });
    const remove = t.steps.find((s) => /remove the old/.test(s.narration));
    const labels = remove?.highlights.map((h) => `${h.state}:${h.label ?? ""}`).sort();
    expect(labels).toEqual(["change:copy", "fail:delete"]);
  });
  it("LCA matches a reference ancestor search", () => {
    fc.assert(
      fc.property(uniq(2, 12), fc.nat(), fc.nat(), (values, i, j) => {
        const p = values[i % values.length] ?? 0;
        const q = values[j % values.length] ?? 0;
        const t = trace(bstLca, { values, p, q });
        wellFormed(t);
        const pathTo = (v: number) => {
          const out: number[] = [];
          let n = buildBst(values);
          while (n) {
            out.push(n.value);
            if (v === n.value) break;
            n = v < n.value ? n.left : n.right;
          }
          return out;
        };
        const a = pathTo(p);
        const b = pathTo(q);
        let lca = a[0];
        for (let k = 0; k < Math.min(a.length, b.length) && a[k] === b[k]; k++) lca = a[k];
        expect(t.steps.at(-1)?.vars["at"]).toBe(lca);
      }),
      RUNS,
    );
  });
});

describe("trie", () => {
  it("answers every search exactly like a Set of the inserted words", () => {
    const word = fc.stringMatching(/^[a-d]{1,4}$/);
    fc.assert(
      fc.property(
        fc.array(word, { minLength: 1, maxLength: 6 }),
        fc.array(word, { maxLength: 4 }),
        (inserts, searches) => {
          const t = trace(trie, { words: [...inserts, ...searches.map((s) => `?${s}`)] });
          wellFormed(t);
          const stored = new Set(inserts);
          const answers = t.steps
            .filter((s) => s.vars["found"] !== undefined)
            .map((s) => s.vars["found"]);
          const stuck = t.steps.filter((s) => /is not stored/.test(s.narration)).length;
          const expectedTrue = searches.filter((s) => stored.has(s)).length;
          expect(answers.filter((a) => a === true).length).toBe(expectedTrue);
          expect(answers.filter((a) => a === false).length + stuck).toBe(
            searches.length - expectedTrue,
          );
        },
      ),
      RUNS,
    );
  });
});

describe("linked lists", () => {
  const order = (s: SceneState) => {
    const next = new Map(s.edges.map((e) => [e.from, e.to]));
    const pointedTo = new Set(s.edges.map((e) => e.to));
    let at = s.nodes.find(
      (n) => n.id !== "null" && n.shape !== "label" && !pointedTo.has(n.id),
    )?.id;
    const out: number[] = [];
    while (at && at !== "null") {
      out.push(Number(s.nodes.find((n) => n.id === at)?.label));
      at = next.get(at);
    }
    return out;
  };
  it("sorted insert keeps the list sorted with the new value", () => {
    fc.assert(
      fc.property(fc.array(small, { maxLength: 9 }), small, (values, target) => {
        const t = trace(listInsertSorted, { values, target });
        wellFormed(t);
        expect(order(last(t))).toEqual([...values, target].sort((a, b) => a - b));
      }),
      RUNS,
    );
  });
  it("delete removes the first occurrence only", () => {
    fc.assert(
      fc.property(fc.array(small, { minLength: 1, maxLength: 9 }), small, (values, target) => {
        const t = trace(listDelete, { values, target });
        wellFormed(t);
        const expected = [...values];
        const at = expected.indexOf(target);
        if (at >= 0) expected.splice(at, 1);
        expect(order(last(t))).toEqual(expected);
      }),
      RUNS,
    );
  });
  it("delete shows the relink before the node goes: the node drops out of the row, prev points past it", () => {
    const t = trace(listDelete, { values: [7, 4, 9, 1, 6], target: 9 });
    const relink = t.steps.find((s) => s.highlights.some((h) => h.target.startsWith("edge.")));
    expect(relink, "a step highlights the new link").toBeDefined();
    const nodes = new Map(relink?.state.nodes.map((n) => [n.id, n]));
    expect(nodes.get("n2")?.y).toBeGreaterThan(nodes.get("n1")?.y ?? 0);
    expect(relink?.state.edges).toContainEqual(expect.objectContaining({ from: "n1", to: "n3" }));
    expect(relink?.highlights).toContainEqual(
      expect.objectContaining({ target: "node.n2", state: "fail", label: "delete" }),
    );
    expect(relink?.highlights).toContainEqual(
      expect.objectContaining({ state: "change", target: expect.stringMatching(/^edge\./) }),
    );
    expect(order(last(t))).toEqual([7, 4, 1, 6]);
  });
  it("cycle detection reports a cycle exactly when there is one", () => {
    fc.assert(
      fc.property(
        fc.array(small, { minLength: 1, maxLength: 9 }),
        fc.integer({ min: -1, max: 9 }),
        (values, loopTo) => {
          const t = trace(listCycle, { values, target: loopTo });
          wellFormed(t);
          const hasCycle = loopTo >= 0 && loopTo < values.length;
          expect(t.steps.at(-1)?.narration).toMatch(hasCycle ? /has a cycle/ : /no cycle/);
        },
      ),
      RUNS,
    );
  });
  it("merge produces the sorted union", () => {
    fc.assert(
      fc.property(fc.array(small, { maxLength: 7 }), fc.array(small, { maxLength: 7 }), (a, b) => {
        const t = trace(listMerge, { a, b });
        wellFormed(t);
        const merged = last(t)
          .nodes.filter((n) => n.y > 2 && n.shape !== "label")
          .sort((x, y) => x.x - y.x)
          .map((n) => Number(n.label));
        expect(merged).toEqual([...a, ...b].sort((x, y) => x - y));
      }),
      RUNS,
    );
  });
});

describe("hashing and the ring buffer", () => {
  it("chaining puts every distinct key in bucket key mod m, in insertion order", () => {
    fc.assert(
      fc.property(
        fc.array(small, { maxLength: 12 }),
        fc.integer({ min: 1, max: 7 }),
        (keys, size) => {
          const t = trace(hashChaining, { keys, size });
          wellFormed(t);
          const s = last(t);
          for (let b = 0; b < size; b++) {
            const chain = s.nodes
              .filter((n) => n.shape !== "circle" && n.shape !== "label" && n.y === b * 0.85)
              .sort((x, y) => x.x - y.x)
              .map((n) => Number(n.label));
            expect(chain).toEqual(
              [...new Set(keys)].filter((k) => ((k % size) + size) % size === b),
            );
          }
        },
      ),
      RUNS,
    );
  });
  it("linear probing places keys where a reference table does", () => {
    fc.assert(
      fc.property(
        fc.array(small, { maxLength: 10 }),
        fc.integer({ min: 1, max: 9 }),
        (keys, size) => {
          const t = trace(hashProbing, { keys, size });
          wellFormed(t);
          const ref: (number | null)[] = Array(size).fill(null);
          for (const k of keys) {
            if (ref.every((s) => s !== null && s !== k)) continue;
            let i = ((k % size) + size) % size;
            while (ref[i] !== null && ref[i] !== k) i = (i + 1) % size;
            ref[i] = k;
          }
          const got: (number | null)[] = Array(size).fill(null);
          for (const n of last(t).nodes)
            if (n.y === 0 && n.shape !== "circle" && n.shape !== "label")
              got[Math.round(n.x)] = Number(n.label);
          expect(got).toEqual(ref);
        },
      ),
      RUNS,
    );
  });
  it("ring buffer holds what a capacity-6 queue holds", () => {
    const ops = fc.array(fc.oneof(small.map(String), fc.constant("dequeue"), fc.constant("peek")), {
      maxLength: 20,
    });
    fc.assert(
      fc.property(ops, (o) => {
        const t = trace(ringBuffer, { ops: o });
        wellFormed(t);
        const ref: string[] = [];
        for (const op of o) {
          if (op === "dequeue") ref.shift();
          else if (op !== "peek" && ref.length < 6) ref.push(op);
        }
        const values = last(t)
          .nodes.map((n) => n.label)
          .filter((l) => l !== "·");
        expect([...values].sort()).toEqual([...ref].sort());
      }),
      RUNS,
    );
  });
});
