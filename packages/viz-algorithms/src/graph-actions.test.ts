/**
 * Graph actions are true to the scene (D47 phase 4, the rest of the family): BFS explores with
 * the right verdict and distance, DFS descends only into unvisited nodes in visiting order,
 * Kahn in-degrees are the labelled ones, and union-find paths, compressions and unions are the
 * parent pointers drawn. Predict answers here are checked against the revealed step too.
 */
import type { SceneState, StepYield } from "@shivumat/viz-core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bfs, dfs, dijkstra, gridBfs, topoSort, unionFind } from "./index.js";

const names = ["A", "B", "C", "D", "E", "F"];
const graphs = fc
  .array(fc.record({ a: fc.constantFrom(...names), b: fc.constantFrom(...names) }), {
    minLength: 1,
    maxLength: 9,
  })
  .map((es) => es.filter((e) => e.a !== e.b).map((e) => `${e.a}-${e.b}`))
  .filter((es) => es.length > 0);

const label = (s: SceneState, target: string | undefined) =>
  s.nodes.find((n) => `node.${n.id}` === target)?.label ?? "";
/** The number after the dot in a label like "C·2", or null when there is none. */
const after = (s: SceneState, target: string | undefined) => {
  const m = /·(\d+)$/.exec(label(s, target));
  return m ? Number(m[1]) : null;
};
const steps = (run: Iterable<StepYield<SceneState>>) => [...run];
const queued = (s: SceneState) =>
  s.nodes.filter((n) => n.id.startsWith("q-")).map((n) => `node.g-${n.id.slice(2)}`);

describe("BFS actions", () => {
  it("explore: fresh means unseen before, distance = d(u) + 1, and it joins the queue", () => {
    fc.assert(
      fc.property(graphs, (edges) => {
        const all = steps(bfs.run({ edges, start: edges[0]?.[0] ?? "A" }));
        all.forEach((step, k) => {
          const a = step.action;
          const prev = all[k - 1]?.state;
          if (a?.verb === "dequeue" && prev && k > 1) {
            // The node that leaves is the front of the queue drawn a step earlier.
            expect(queued(prev)[0]).toBe(a.targets[0]);
            const p = step.predict;
            if (p) expect(`node.g-${p.choices[p.answer]}`).toBe(a.targets[0]);
          }
          if (a?.verb !== "explore" || !prev) return;
          const [u, v] = a.targets;
          const d = a.detail ?? {};
          expect(d.fresh).toBe(after(prev, v) === null);
          expect(after(step.state, v)).toBe(d.distance);
          if (d.fresh) {
            expect(d.distance).toBe((after(step.state, u) ?? -1) + 1);
            expect(queued(step.state)).toContain(v);
          }
        });
      }),
      { numRuns: 200 },
    );
  });
});

describe("DFS actions", () => {
  it("visits are numbered in order, descents go only to unvisited nodes, and predicts match", () => {
    fc.assert(
      fc.property(graphs, (edges) => {
        const all = steps(dfs.run({ edges, start: edges[0]?.[0] ?? "A" }));
        let n = 0;
        all.forEach((step, k) => {
          const a = step.action;
          if (a?.verb === "visit") {
            n++;
            expect(a.detail?.order).toBe(n);
            expect(after(step.state, a.targets[0])).toBe(n);
          }
          if (a?.verb === "descend") expect(after(step.state, a.targets[1])).toBeNull();
          if (a?.verb === "back") expect(after(step.state, a.targets[0])).not.toBeNull();
          const p = step.predict;
          if (p) {
            expect(["descend", "return"]).toContain(a?.verb);
            expect(p.answer).toBe(a?.verb === "descend" ? 0 : 1);
            expect(["visit", "back"]).toContain(all[k - 1]?.action?.verb);
          }
        });
      }),
      { numRuns: 200 },
    );
  });
});

describe("topological sort actions", () => {
  it("removing an edge leaves the labelled in-degree, and ready means zero", () => {
    const dags = fc
      .array(fc.tuple(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 5 })), {
        maxLength: 9,
      })
      .map((ps) =>
        ps.filter(([x, y]) => x < y).map(([x, y]) => `${names[x] ?? "A"}-${names[y] ?? "B"}`),
      )
      .filter((es) => es.length > 0);
    fc.assert(
      fc.property(dags, (edges) => {
        let position = 0;
        for (const step of topoSort.run({ edges, start: "A" })) {
          const a = step.action;
          if (a?.verb === "take") expect(a.detail?.position).toBe(++position);
          if (a?.verb !== "remove-edge") continue;
          // A node already taken shows its plain name; otherwise the label carries its in-degree.
          expect(after(step.state, a.targets[1]) ?? 0).toBe(a.detail?.indegree);
          expect(a.detail?.ready).toBe(a.detail?.indegree === 0);
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("Dijkstra predicts", () => {
  it("the node asked about is the one that settles", () => {
    const weighted = graphs.map((es) => es.map((e, i) => `${e}:${(i % 7) + 1}`));
    fc.assert(
      fc.property(weighted, (edges) => {
        for (const step of dijkstra.run({ edges, start: edges[0]?.[0] ?? "A" })) {
          const p = step.predict;
          if (!p) continue;
          expect(step.action?.verb).toBe("settle");
          expect(`node.g-${p.choices[p.answer]}`).toBe(step.action?.targets[0]);
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("union-find actions", () => {
  const parentOf = (s: SceneState, v: number) => {
    const e = s.edges.find((x) => x.from === `u${v}`);
    return e ? Number(e.to.slice(1)) : v;
  };
  it("find walks the drawn parent chain to a root; compress and union rewire to the root", () => {
    const input = fc.record({
      size: fc.integer({ min: 2, max: 10 }),
      unions: fc.array(fc.tuple(fc.integer({ min: 0, max: 9 }), fc.integer({ min: 0, max: 9 })), {
        maxLength: 10,
      }),
    });
    fc.assert(
      fc.property(input, (inp) => {
        for (const step of unionFind.run(inp)) {
          const a = step.action;
          const d = a?.detail ?? {};
          if (a?.verb === "find") {
            const path = d.path as number[];
            for (let i = 0; i + 1 < path.length; i++)
              expect(parentOf(step.state, path[i] ?? -1)).toBe(path[i + 1]);
            expect(parentOf(step.state, Number(d.root))).toBe(d.root);
          }
          if (a?.verb === "compress")
            for (const m of d.moved as number[]) expect(parentOf(step.state, m)).toBe(d.root);
          if (a?.verb === "union") {
            if (d.joined) expect(parentOf(step.state, Number(d.rb))).toBe(d.ra);
            else expect(d.ra).toBe(d.rb);
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("grid BFS queue", () => {
  const grids = fc
    .array(fc.array(fc.constantFrom(".", ".", ".", "#"), { minLength: 2, maxLength: 6 }), {
      minLength: 2,
      maxLength: 5,
    })
    .map((cells) => {
      const w = Math.max(...cells.map((r) => r.length));
      const rows = cells.map((r) => r.join("").padEnd(w, "."));
      rows[0] = `S${rows[0]?.slice(1) ?? ""}`;
      const last = rows.length - 1;
      rows[last] = `${rows[last]?.slice(0, -1) ?? ""}E`;
      return rows;
    });

  it("draws the queue as a row, front first, one entry per queued cell, labelled by distance", () => {
    fc.assert(
      fc.property(grids, (rows) => {
        for (const step of gridBfs.run({ rows }) as Iterable<StepYield<SceneState>>) {
          const queued = step.state.nodes.filter((n) => n.id.startsWith("q-"));
          if (typeof step.vars["queued"] === "number")
            expect(queued).toHaveLength(step.vars["queued"]);
          // FIFO: entries left to right, distances never drop and span at most two waves.
          const xs = queued.map((n) => n.x);
          expect(xs).toEqual([...xs].sort((a, b) => a - b));
          const ds = queued.map((n) => Number(n.label));
          expect(ds).toEqual([...ds].sort((a, b) => a - b));
          if (ds.length) expect((ds.at(-1) ?? 0) - (ds[0] ?? 0)).toBeLessThanOrEqual(1);
          // Each entry's label is the distance its grid cell shows.
          for (const q of queued) {
            const cell = step.state.nodes.find((n) => n.id === q.id.slice(2));
            if (cell && cell.label !== "S" && cell.label !== "E") expect(q.label).toBe(cell.label);
          }
          if (queued.length)
            expect(step.state.nodes.some((n) => n.id === "cap-queue" && n.label === "queue")).toBe(
              true,
            );
        }
      }),
      { numRuns: 200 },
    );
  });
});
