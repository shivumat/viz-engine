import type { Algorithm, Json, SceneState, Trace } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bfs, dfs, dijkstra, gridBfs, parseEdges, topoSort, unionFind } from "./graphs.js";

const RUNS = { numRuns: 250 };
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
    const nodes = new Set(step.state.nodes.map((n) => n.id));
    const edges = new Set(step.state.edges.map((e) => e.id));
    for (const h of step.highlights) {
      const [kind, ...rest] = h.target.split(".");
      expect(
        kind === "node" ? nodes.has(rest.join(".")) : edges.has(rest.join(".")),
        `${h.target}`,
      ).toBe(true);
    }
  }
}

const NAMES = ["A", "B", "C", "D", "E", "F", "G"];
const graph = fc
  .array(
    fc.tuple(
      fc.integer({ min: 0, max: 6 }),
      fc.integer({ min: 0, max: 6 }),
      fc.integer({ min: 1, max: 9 }),
    ),
    { minLength: 1, maxLength: 10 },
  )
  .map((es) => {
    const seen = new Set<string>();
    return es
      .filter(([a, b]) => a !== b)
      .map(([a, b, w]) => (a < b ? [a, b, w] : [b, a, w]) as [number, number, number])
      .filter(([a, b]) => !seen.has(`${a}-${b}`) && seen.add(`${a}-${b}`) !== undefined)
      .map(([a, b, w]) => `${NAMES[a]}-${NAMES[b]}:${w}`);
  })
  .filter((es) => es.length > 0);

function adjacency(edges: string[], directed: boolean) {
  const { nodes, list } = parseEdges(edges);
  const adj = new Map<string, { to: string; w: number }[]>(nodes.map((n) => [n, []]));
  for (const e of list) {
    adj.get(e.a)?.push({ to: e.b, w: e.w });
    if (!directed) adj.get(e.b)?.push({ to: e.a, w: e.w });
  }
  for (const l of adj.values()) l.sort((x, y) => x.to.localeCompare(y.to));
  return { nodes, adj, list };
}

describe("graph algorithms vs references", () => {
  it("BFS distances match a reference BFS", () => {
    fc.assert(
      fc.property(graph, (edges) => {
        const { nodes, adj } = adjacency(edges, false);
        const start = nodes[0] ?? "A";
        const t = trace(bfs, { edges, start });
        wellFormed(t);
        const ref = new Map([[start, 0]]);
        const q = [start];
        while (q.length) {
          const u = q.shift() ?? "";
          for (const { to } of adj.get(u) ?? [])
            if (!ref.has(to)) {
              ref.set(to, (ref.get(u) ?? 0) + 1);
              q.push(to);
            }
        }
        for (const n of t.steps.at(-1)?.state.nodes.filter((x) => x.id.startsWith("g-")) ?? []) {
          const name = n.id.slice(2);
          expect(n.label).toBe(ref.has(name) ? `${name}·${ref.get(name)}` : name);
        }
      }),
      RUNS,
    );
  });

  it("DFS visits in the order of a reference recursive DFS", () => {
    fc.assert(
      fc.property(graph, (edges) => {
        const { nodes, adj } = adjacency(edges, false);
        const start = nodes[0] ?? "A";
        const t = trace(dfs, { edges, start });
        wellFormed(t);
        const order: string[] = [];
        const seen = new Set<string>();
        const go = (u: string) => {
          seen.add(u);
          order.push(u);
          for (const { to } of adj.get(u) ?? []) if (!seen.has(to)) go(to);
        };
        go(start);
        expect(t.steps.at(-1)?.narration).toBe(`Depth-first order: ${order.join(", ")}.`);
      }),
      RUNS,
    );
  });

  it("topological sort respects every edge, or reports a cycle exactly when one exists", () => {
    const dag = fc
      .array(fc.tuple(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 6 })), {
        minLength: 1,
        maxLength: 10,
      })
      .map((es) => [
        ...new Set(es.filter(([a, b]) => a !== b).map(([a, b]) => `${NAMES[a]}-${NAMES[b]}`)),
      ])
      .filter((es) => es.length > 0);
    fc.assert(
      fc.property(dag, (edges) => {
        const t = trace(topoSort, { edges, start: "" });
        wellFormed(t);
        const { nodes, list } = adjacency(edges, true);
        // Reference cycle check by DFS colours.
        const colour = new Map<string, number>();
        let cyclic = false;
        const visit = (u: string) => {
          colour.set(u, 1);
          for (const e of list.filter((x) => x.a === u)) {
            if (colour.get(e.b) === 1) cyclic = true;
            else if (!colour.get(e.b)) visit(e.b);
          }
          colour.set(u, 2);
        };
        nodes.forEach((n) => colour.get(n) || visit(n));
        const msg = t.steps.at(-1)?.narration ?? "";
        if (cyclic) expect(msg).toMatch(/cycle/);
        else {
          const order = msg.replace("Topological order: ", "").replace(/\.$/, "").split(" → ");
          for (const e of list) expect(order.indexOf(e.a)).toBeLessThan(order.indexOf(e.b));
        }
      }),
      RUNS,
    );
  });

  it("Dijkstra distances match Floyd–Warshall", () => {
    fc.assert(
      fc.property(graph, (edges) => {
        const { nodes, list } = adjacency(edges, false);
        const start = nodes[0] ?? "A";
        const t = trace(dijkstra, { edges, start });
        wellFormed(t);
        const d = new Map(
          nodes.map((a) => [a, new Map(nodes.map((b) => [b, a === b ? 0 : Infinity]))]),
        );
        for (const e of list) {
          d.get(e.a)?.set(e.b, Math.min(d.get(e.a)?.get(e.b) ?? Infinity, e.w));
          d.get(e.b)?.set(e.a, Math.min(d.get(e.b)?.get(e.a) ?? Infinity, e.w));
        }
        for (const k of nodes)
          for (const i of nodes)
            for (const j of nodes) {
              const via = (d.get(i)?.get(k) ?? Infinity) + (d.get(k)?.get(j) ?? Infinity);
              if (via < (d.get(i)?.get(j) ?? Infinity)) d.get(i)?.set(j, via);
            }
        for (const n of t.steps.at(-1)?.state.nodes.filter((x) => x.id.startsWith("g-")) ?? []) {
          const name = n.id.slice(2);
          const ref = d.get(start)?.get(name) ?? Infinity;
          expect(n.label).toBe(`${name} ${ref === Infinity ? "∞" : ref}`);
        }
      }),
      RUNS,
    );
  });

  it("union-find ends with the same sets as a reference", () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.integer({ min: 0, max: 7 }), fc.integer({ min: 0, max: 7 })), {
          maxLength: 10,
        }),
        (unions) => {
          const t = trace(unionFind, { size: 8, unions });
          wellFormed(t);
          const ref = Array.from({ length: 8 }, (_, i) => i);
          const find = (x: number): number => (ref[x] === x ? x : find(ref[x] ?? x));
          for (const [a, b] of unions) ref[find(b)] = find(a);
          const s = t.steps.at(-1)?.state;
          const parent = new Map(
            s?.edges.map((e) => [Number(e.from.slice(1)), Number(e.to.slice(1))]),
          );
          const root = (x: number): number => (parent.has(x) ? root(parent.get(x) ?? x) : x);
          for (let a = 0; a < 8; a++)
            for (let b = 0; b < 8; b++) expect(root(a) === root(b)).toBe(find(a) === find(b));
        },
      ),
      RUNS,
    );
  });

  it("grid BFS finds the reference shortest distance, or reports no path", () => {
    const grid = fc
      .array(fc.array(fc.constantFrom(".", ".", ".", "#"), { minLength: 5, maxLength: 5 }), {
        minLength: 4,
        maxLength: 4,
      })
      .map((rows) => {
        const g: string[][] = rows.map((r) => [...r]);
        (g[0] ?? [])[0] = "S";
        (g[3] ?? [])[4] = "E";
        return g.map((r) => r.join(""));
      });
    fc.assert(
      fc.property(grid, (rows) => {
        const t = trace(gridBfs, { rows });
        wellFormed(t);
        const dist = new Map<string, number>([["0,0", 0]]);
        const q: [number, number][] = [[0, 0]];
        while (q.length) {
          const [x, y] = q.shift() ?? [0, 0];
          for (const [dx, dy] of [
            [0, -1],
            [1, 0],
            [0, 1],
            [-1, 0],
          ]) {
            const nx = x + (dx ?? 0);
            const ny = y + (dy ?? 0);
            if (
              nx < 0 ||
              ny < 0 ||
              nx >= 5 ||
              ny >= 4 ||
              rows[ny]?.[nx] === "#" ||
              dist.has(`${nx},${ny}`)
            )
              continue;
            dist.set(`${nx},${ny}`, (dist.get(`${x},${y}`) ?? 0) + 1);
            q.push([nx, ny]);
          }
        }
        const last = t.steps.at(-1);
        if (dist.has("4,3")) expect(last?.vars["length"]).toBe(dist.get("4,3"));
        else expect(last?.narration).toMatch(/no path/);
      }),
      RUNS,
    );
  });
});
