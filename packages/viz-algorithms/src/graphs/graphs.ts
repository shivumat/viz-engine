import type {
  Algorithm,
  Highlight,
  SceneEdge,
  SceneNode,
  SceneState,
  StepYield,
} from "@shivumat/viz-core";
import { caption, hl } from "../structures/common.js";

type Yield = StepYield<SceneState>;

/** An edge list: "A-B" (or "A-B:4" with a weight). Nodes are named by short strings. */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type GraphInput = { edges: string[]; start: string };

interface Edge {
  a: string;
  b: string;
  w: number;
}

export function parseEdges(edges: readonly string[]): { nodes: string[]; list: Edge[] } {
  const list: Edge[] = [];
  const names = new Set<string>();
  for (const e of edges) {
    const m = /^([A-Za-z0-9]{1,3})-([A-Za-z0-9]{1,3})(?::(\d+))?$/.exec(e.trim());
    if (!m?.[1] || !m[2]) continue;
    list.push({ a: m[1], b: m[2], w: Number(m[3] ?? 1) });
    names.add(m[1]);
    names.add(m[2]);
  }
  return { nodes: [...names].sort(), list };
}

const eh = (id: string, state: Highlight["state"]): Highlight => ({ target: `edge.${id}`, state });

/**
 * Up to four choices that include the answer, in name order (so the answer's position isn't a
 * giveaway): the answer plus the first others by name.
 */
export function pick(options: readonly string[], answer: string): string[] {
  const others = [...new Set(options)].filter((o) => o !== answer).sort();
  return [answer, ...others.slice(0, 3)].sort();
}

/** Nodes on a circle (sorted by name), so any small graph gets a stable, readable layout. */
function graphScene(
  nodes: readonly string[],
  list: readonly Edge[],
  opts: {
    directed?: boolean;
    weighted?: boolean;
    labels?: Map<string, string>;
    extra?: SceneNode[];
  } = {},
): SceneState {
  const n = nodes.length;
  const r = Math.max(1.4, n * 0.42);
  const sceneNodes: SceneNode[] = nodes.map((name, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, n);
    return {
      id: `g-${name}`,
      label: opts.labels?.get(name) ?? name,
      x: r + r * Math.cos(angle),
      y: r + r * Math.sin(angle),
      shape: "circle",
    };
  });
  const edges: SceneEdge[] = list.map((e) => ({
    id: `${e.a}-${e.b}`,
    from: `g-${e.a}`,
    to: `g-${e.b}`,
    ...(opts.weighted ? { label: String(e.w) } : {}),
    ...(opts.directed ? {} : { undirected: true }),
  }));
  return {
    nodes: [...sceneNodes, ...(opts.extra ?? [])],
    edges,
    alt: `Graph with nodes ${nodes.join(", ")} and edges ${list.map((e) => `${e.a}${opts.directed ? "→" : "–"}${e.b}${opts.weighted ? ` (${e.w})` : ""}`).join(", ")}.`,
  };
}

function neighbours(
  list: readonly Edge[],
  directed: boolean,
): Map<string, { to: string; w: number; id: string }[]> {
  const adj = new Map<string, { to: string; w: number; id: string }[]>();
  const add = (u: string, v: string, w: number, id: string) => {
    const l = adj.get(u) ?? [];
    l.push({ to: v, w, id });
    adj.set(u, l);
  };
  for (const e of list) {
    add(e.a, e.b, e.w, `${e.a}-${e.b}`);
    if (!directed) add(e.b, e.a, e.w, `${e.a}-${e.b}`);
  }
  for (const l of adj.values()) l.sort((x, y) => x.to.localeCompare(y.to));
  return adj;
}

const bfsCode = [
  "function bfs(graph, start) {",
  "  const seen = new Set([start]), queue = [start];",
  "  while (queue.length) {",
  "    const u = queue.shift();",
  "    for (const v of graph[u]) {",
  "      if (!seen.has(v)) { seen.add(v); queue.push(v); }",
  "    }",
  "  }",
  "}",
];

/** Breadth-first search: visit in rings of distance, using a queue (shown as a row). */
export const bfs: Algorithm<GraphInput, SceneState> = {
  meta: {
    id: "bfs",
    topic: "graphs",
    title: "Breadth-first search",
    complexity: { time: "O(V + E)", space: "O(V)" },
    code: { language: "ts", lines: bfsCode },
  },
  *run({ edges, start }): Generator<Yield, void, undefined> {
    const { nodes, list } = parseEdges(edges);
    const adj = neighbours(list, false);
    const dist = new Map<string, number>([[start, 0]]);
    const queue = [start];
    const done: string[] = [];
    const tree: string[] = [];
    let visits = 0;
    const r = Math.max(1.4, nodes.length * 0.42);
    const scene = () => {
      const labels = new Map(nodes.map((n) => [n, dist.has(n) ? `${n}·${dist.get(n)}` : n]));
      const extra = [
        caption("q", "queue", -0.6, 2 * r + 1.4),
        ...queue.map((q, i): SceneNode => ({ id: `q-${q}`, label: q, x: 0.6 + i, y: 2 * r + 1.4 })),
      ];
      return graphScene(nodes, list, { labels, extra });
    };
    const base = (): Highlight[] => [
      ...done.map((d) => hl(`g-${d}`, "done")),
      ...tree.map((t) => eh(t, "done")),
    ];
    if (!nodes.includes(start)) return;
    yield {
      line: 2,
      narration: `Start at ${start} (distance 0). The queue holds the nodes waiting to be explored.`,
      state: scene(),
      vars: { start },
      highlights: [hl(`g-${start}`, "active", "start")],
      counters: { visits },
      action: { verb: "start", targets: [`node.g-${start}`] },
    };
    let firstOut = true;
    while (queue.length) {
      // Who is waiting, before the front leaves: the choices for "who comes out next?".
      const waiting = [...queue].sort();
      const u = queue.shift() ?? "";
      visits++;
      yield {
        line: 4,
        narration: `Take ${u} from the front of the queue.`,
        state: scene(),
        vars: { u, distance: dist.get(u) ?? 0 },
        highlights: [...base(), hl(`g-${u}`, "active", "u")],
        counters: { visits },
        action: {
          verb: "dequeue",
          targets: [`node.g-${u}`],
          detail: { distance: dist.get(u) ?? 0 },
        },
        predict:
          firstOut || waiting.length < 2
            ? undefined
            : {
                question: `The queue holds ${waiting.length} nodes. Which one leaves it next?`,
                choices: pick(waiting, u),
                answer: pick(waiting, u).indexOf(u),
                explanation: `A queue is first in, first out: ${u} joined it before the others.`,
              },
      };
      firstOut = false;
      for (const { to, id } of adj.get(u) ?? []) {
        if (dist.has(to)) {
          yield {
            line: 6,
            narration: `${to} is already seen: skip it.`,
            state: scene(),
            vars: { u, v: to },
            highlights: [
              ...base(),
              hl(`g-${u}`, "active", "u"),
              hl(`g-${to}`, "compare"),
              eh(id, "compare"),
            ],
            counters: { visits },
            action: {
              verb: "explore",
              targets: [`node.g-${u}`, `node.g-${to}`, `edge.${id}`],
              detail: { fresh: false, distance: dist.get(to) ?? 0 },
            },
          };
          continue;
        }
        dist.set(to, (dist.get(u) ?? 0) + 1);
        queue.push(to);
        tree.push(id);
        yield {
          line: 6,
          narration: `${to} is new: distance ${dist.get(to)}, join the back of the queue.`,
          state: scene(),
          vars: { u, v: to, distance: dist.get(to) ?? 0 },
          highlights: [
            ...base(),
            hl(`g-${u}`, "active", "u"),
            hl(`g-${to}`, "change"),
            hl(`q-${to}`, "change"),
          ],
          counters: { visits },
          action: {
            verb: "explore",
            targets: [`node.g-${u}`, `node.g-${to}`, `edge.${id}`],
            detail: { fresh: true, distance: dist.get(to) ?? 0 },
          },
        };
      }
      done.push(u);
    }
    yield {
      line: 9,
      narration: `Done. Distances from ${start}: ${nodes
        .filter((n) => dist.has(n))
        .map((n) => `${n} ${dist.get(n)}`)
        .join(
          ", ",
        )}${nodes.some((n) => !dist.has(n)) ? `; unreachable: ${nodes.filter((n) => !dist.has(n)).join(", ")}` : ""}.`,
      state: scene(),
      vars: { visited: visits },
      highlights: base(),
      counters: { visits },
      action: { verb: "finish", targets: [] },
    };
  },
};

const dfsCode = [
  "function dfs(graph, u, seen = new Set()) {",
  "  seen.add(u);",
  "  for (const v of graph[u]) {",
  "    if (!seen.has(v)) dfs(graph, v, seen);",
  "  }",
  "}",
];

/** Depth-first search: go as deep as possible, then back up; the call stack is shown as a column. */
export const dfs: Algorithm<GraphInput, SceneState> = {
  meta: {
    id: "dfs",
    topic: "graphs",
    title: "Depth-first search",
    complexity: { time: "O(V + E)", space: "O(V) for the stack" },
    code: { language: "ts", lines: dfsCode },
  },
  *run({ edges, start }): Generator<Yield, void, undefined> {
    const { nodes, list } = parseEdges(edges);
    const adj = neighbours(list, false);
    const seen = new Set<string>();
    const order: string[] = [];
    const stack: string[] = [];
    const tree: string[] = [];
    let visits = 0;
    const r = Math.max(1.4, nodes.length * 0.42);
    const scene = () => {
      const labels = new Map(order.map((n, i) => [n, `${n}·${i + 1}`]));
      const extra = [
        caption("s", "call stack ↑", 2 * r + 2.2, 2 * r + 0.6),
        ...stack.map((s, k): SceneNode => ({
          id: `s-${s}`,
          label: s,
          x: 2 * r + 2.2,
          y: 2 * r - k * 0.75,
        })),
      ];
      return graphScene(nodes, list, { labels, extra });
    };
    const base = (): Highlight[] => [
      ...order.map((d) => hl(`g-${d}`, "done")),
      ...tree.map((t) => eh(t, "done")),
    ];
    if (!nodes.includes(start)) return;
    yield {
      line: 1,
      narration: `Start a depth-first search at ${start}. Numbers show the visiting order.`,
      state: scene(),
      vars: { start },
      highlights: [hl(`g-${start}`, "active", "start")],
      counters: { visits },
      action: { verb: "start", targets: [`node.g-${start}`] },
    };
    // Asked before DFS leaves a node or goes deeper: the decision every DFS step makes.
    const deeperOrBack = (u: string, deeper: boolean) => ({
      question: `At ${u}: does DFS go deeper, or return?`,
      choices: ["Go deeper", `Return from ${u}`],
      answer: deeper ? 0 : 1,
      explanation: deeper
        ? `${u} still has an unvisited neighbour, so DFS goes into it before anything else.`
        : `Every neighbour of ${u} is visited, so its call returns.`,
    });
    const visit = function* (u: string): Generator<Yield, void, undefined> {
      seen.add(u);
      order.push(u);
      stack.push(u);
      visits++;
      yield {
        line: 2,
        narration: `Visit ${u} (number ${order.length}); it goes on the call stack.`,
        state: scene(),
        vars: { u, depth: stack.length },
        highlights: [...base(), hl(`g-${u}`, "change", "u"), hl(`s-${u}`, "change")],
        counters: { visits },
        action: { verb: "visit", targets: [`node.g-${u}`], detail: { order: order.length } },
      };
      for (const { to, id } of adj.get(u) ?? []) {
        if (seen.has(to)) continue;
        tree.push(id);
        yield {
          line: 4,
          narration: `${to} is unvisited: go deeper, from ${u} to ${to}.`,
          state: scene(),
          vars: { u, v: to },
          highlights: [...base(), hl(`g-${u}`, "active", "u"), eh(id, "change")],
          counters: { visits },
          action: { verb: "descend", targets: [`node.g-${u}`, `node.g-${to}`, `edge.${id}`] },
          predict: deeperOrBack(u, true),
        };
        yield* visit(to);
        yield {
          line: 3,
          narration: `Back at ${u}: look at its next neighbour.`,
          state: scene(),
          vars: { u },
          highlights: [...base(), hl(`g-${u}`, "active", "u")],
          counters: { visits },
          action: { verb: "back", targets: [`node.g-${to}`, `node.g-${u}`, `edge.${id}`] },
        };
      }
      stack.pop();
      yield {
        line: 5,
        narration: `${u} has no unvisited neighbours left: return.`,
        state: scene(),
        vars: { u, depth: stack.length },
        highlights: base(),
        counters: { visits },
        action: { verb: "return", targets: [`node.g-${u}`] },
        predict: deeperOrBack(u, false),
      };
    };
    yield* visit(start);
    yield {
      line: 6,
      narration: `Depth-first order: ${order.join(", ")}.`,
      state: scene(),
      vars: { visited: visits },
      highlights: base(),
      counters: { visits },
      action: { verb: "finish", targets: [] },
    };
  },
};

const topoCode = [
  "function topoSort(graph) {",
  "  const indeg = countIncomingEdges(graph);",
  "  const ready = nodesWith(indeg, 0), order = [];",
  "  while (ready.length) {",
  "    const u = ready.shift(); order.push(u);",
  "    for (const v of graph[u]) if (--indeg[v] === 0) ready.push(v);",
  "  }",
  "  return order.length === graph.size ? order : 'cycle';",
  "}",
];

/** Kahn's topological sort: repeatedly take a node nothing points into. Labels show in-degrees. */
export const topoSort: Algorithm<GraphInput, SceneState> = {
  meta: {
    id: "topological-sort",
    topic: "graphs",
    title: "Topological sort (Kahn)",
    complexity: { time: "O(V + E)", space: "O(V)" },
    code: { language: "ts", lines: topoCode },
  },
  *run({ edges }): Generator<Yield, void, undefined> {
    const { nodes, list } = parseEdges(edges);
    const adj = neighbours(list, true);
    const indeg = new Map(nodes.map((n) => [n, 0]));
    for (const e of list) indeg.set(e.b, (indeg.get(e.b) ?? 0) + 1);
    const ready = nodes.filter((n) => indeg.get(n) === 0);
    const order: string[] = [];
    let steps = 0;
    const r = Math.max(1.4, nodes.length * 0.42);
    const scene = () => {
      const labels = new Map(nodes.map((n) => [n, order.includes(n) ? n : `${n}·${indeg.get(n)}`]));
      const extra = [
        caption("o", "order", -0.6, 2 * r + 1.4),
        ...order.map((o, i): SceneNode => ({ id: `o-${o}`, label: o, x: 0.6 + i, y: 2 * r + 1.4 })),
      ];
      return graphScene(nodes, list, { directed: true, labels, extra });
    };
    const done = (): Highlight[] => order.map((o) => hl(`g-${o}`, "done"));
    yield {
      line: 2,
      narration: `Count incoming edges for each node (shown after the dot). Ready now: ${ready.join(", ") || "none"}.`,
      state: scene(),
      vars: { ready: ready.join(", ") },
      highlights: ready.map((n) => hl(`g-${n}`, "active")),
      counters: { steps },
    };
    while (ready.length) {
      const u = ready.shift() ?? "";
      order.push(u);
      steps++;
      yield {
        line: 5,
        narration: `Take ${u}: nothing left points into it. It is number ${order.length} in the order.`,
        state: scene(),
        vars: { u, ready: ready.join(", ") },
        highlights: [...done(), hl(`o-${u}`, "change")],
        counters: { steps },
        action: { verb: "take", targets: [`node.g-${u}`], detail: { position: order.length } },
      };
      for (const { to, id } of adj.get(u) ?? []) {
        indeg.set(to, (indeg.get(to) ?? 0) - 1);
        steps++;
        const nowReady = indeg.get(to) === 0;
        if (nowReady) ready.push(to);
        yield {
          line: 6,
          narration: `Remove the edge ${u}→${to}: ${to} now has ${indeg.get(to)} incoming${nowReady ? ", so it is ready" : ""}.`,
          state: scene(),
          vars: { u, v: to, ready: ready.join(", ") },
          highlights: [...done(), eh(id, "fail"), hl(`g-${to}`, nowReady ? "active" : "compare")],
          counters: { steps },
          action: {
            verb: "remove-edge",
            targets: [`node.g-${u}`, `node.g-${to}`, `edge.${id}`],
            detail: { indegree: indeg.get(to) ?? 0, ready: nowReady },
          },
        };
      }
    }
    const complete = order.length === nodes.length;
    yield {
      line: 8,
      narration: complete
        ? `Topological order: ${order.join(" → ")}.`
        : `Only ${order.length} of ${nodes.length} nodes came out: the rest are on a cycle, so no order exists.`,
      state: scene(),
      vars: { order: order.join(", ") },
      highlights: complete
        ? done()
        : nodes.filter((n) => !order.includes(n)).map((n) => hl(`g-${n}`, "fail")),
      counters: { steps },
    };
  },
};

const dijkstraCode = [
  "function dijkstra(graph, start) {",
  "  const dist = { [start]: 0 }, done = new Set();",
  "  while (true) {",
  "    const u = unvisitedWithSmallest(dist, done);",
  "    if (u === undefined) return dist;",
  "    done.add(u);",
  "    for (const [v, w] of graph[u])",
  "      if (dist[u] + w < (dist[v] ?? Infinity)) dist[v] = dist[u] + w;",
  "  }",
  "}",
];

/** Dijkstra's shortest paths: settle the closest unsettled node, then relax its edges. Labels show distances. */
export const dijkstra: Algorithm<GraphInput, SceneState> = {
  meta: {
    id: "dijkstra",
    topic: "graphs",
    title: "Dijkstra's shortest paths",
    complexity: { time: "O((V + E) log V) with a heap", space: "O(V)" },
    code: { language: "ts", lines: dijkstraCode },
  },
  *run({ edges, start }): Generator<Yield, void, undefined> {
    const { nodes, list } = parseEdges(edges);
    const adj = neighbours(list, false);
    const dist = new Map<string, number>([[start, 0]]);
    const via = new Map<string, string>();
    const settled: string[] = [];
    let relaxations = 0;
    const scene = () =>
      graphScene(nodes, list, {
        weighted: true,
        labels: new Map(nodes.map((n) => [n, `${n} ${dist.has(n) ? dist.get(n) : "∞"}`])),
      });
    const base = (): Highlight[] => [
      ...settled.map((s) => hl(`g-${s}`, "done")),
      ...[...via.entries()].filter(([v]) => settled.includes(v)).map(([, id]) => eh(id, "done")),
    ];
    if (!nodes.includes(start)) return;
    yield {
      line: 2,
      narration: `Distance to ${start} is 0; everything else starts at ∞.`,
      state: scene(),
      vars: { start },
      highlights: [hl(`g-${start}`, "active", "start")],
      counters: { relaxations },
      action: { verb: "start", targets: [`node.g-${start}`] },
    };
    for (;;) {
      const candidates = nodes.filter((n) => !settled.includes(n) && dist.has(n));
      if (candidates.length === 0) break;
      const u = candidates.reduce((best, n) =>
        (dist.get(n) ?? Infinity) < (dist.get(best) ?? Infinity) ? n : best,
      );
      settled.push(u);
      // Asked before a settle (not the start's): which tentative distance is smallest?
      const ask =
        settled.length > 1 && candidates.length >= 2
          ? {
              question: `${candidates.length} nodes have a tentative distance. Which one settles next?`,
              choices: pick(candidates, u),
              answer: pick(candidates, u).indexOf(u),
              explanation: `${u} has the smallest tentative distance (${dist.get(u)}); no later path can beat it, since every weight is positive.`,
            }
          : undefined;
      yield {
        predict: ask,
        line: 6,
        narration: `${u} is the closest unsettled node (${dist.get(u)}): its distance is now final.`,
        state: scene(),
        vars: { u, distance: dist.get(u) ?? 0 },
        highlights: [...base(), hl(`g-${u}`, "active", "u")],
        counters: { relaxations },
        action: {
          verb: "settle",
          targets: [`node.g-${u}`],
          detail: { distance: dist.get(u) ?? 0 },
        },
      };
      for (const { to, w, id } of adj.get(u) ?? []) {
        if (settled.includes(to)) continue;
        relaxations++;
        const through = (dist.get(u) ?? 0) + w;
        const better = through < (dist.get(to) ?? Infinity);
        const old = dist.has(to) ? String(dist.get(to)) : "∞";
        const oldValue = dist.get(to) ?? null;
        if (better) {
          dist.set(to, through);
          via.set(to, id);
        }
        yield {
          line: 8,
          narration: better
            ? `Through ${u}: ${dist.get(u)} + ${w} = ${through} < ${old}. Update ${to}.`
            : `Through ${u}: ${dist.get(u)} + ${w} = ${through}, not better than ${old}.`,
          state: scene(),
          vars: { u, v: to, through },
          highlights: [
            ...base(),
            hl(`g-${u}`, "active", "u"),
            hl(`g-${to}`, better ? "change" : "compare"),
            eh(id, better ? "change" : "compare"),
          ],
          counters: { relaxations },
          action: {
            verb: "relax",
            targets: [`node.g-${u}`, `node.g-${to}`, `edge.${id}`],
            detail: { from: dist.get(u) ?? 0, weight: w, through, old: oldValue, better },
          },
        };
      }
    }
    yield {
      line: 5,
      narration: `Shortest distances from ${start}: ${nodes.map((n) => `${n} ${dist.has(n) ? dist.get(n) : "∞"}`).join(", ")}.`,
      state: scene(),
      vars: { settled: settled.length },
      highlights: base(),
      counters: { relaxations },
      action: { verb: "finish", targets: [] },
    };
  },
};

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type UnionInput = { size: number; unions: [number, number][] };

const ufCode = [
  "function find(x) {",
  "  if (parent[x] !== x) parent[x] = find(parent[x]); // path compression",
  "  return parent[x];",
  "}",
  "function union(a, b) {",
  "  const ra = find(a), rb = find(b);",
  "  if (ra !== rb) parent[rb] = ra;",
  "}",
];

/** Union-find with path compression: each set is a tree; find flattens the path it walks. */
export const unionFind: Algorithm<UnionInput, SceneState> = {
  meta: {
    id: "union-find",
    topic: "graphs",
    title: "Union-find (disjoint sets)",
    complexity: { time: "almost O(1) amortised per operation", space: "O(n)" },
    code: { language: "ts", lines: ufCode },
  },
  *run({ size, unions }): Generator<Yield, void, undefined> {
    const n = Math.max(1, Math.min(size, 12));
    const parent = Array.from({ length: n }, (_, i) => i);
    let ops = 0;
    const scene = (): SceneState => {
      // Forest layout: roots side by side, each tree laid out by depth.
      const kids = new Map<number, number[]>();
      parent.forEach((p, i) => {
        if (p !== i) kids.set(p, [...(kids.get(p) ?? []), i]);
      });
      const nodes: SceneNode[] = [];
      const edges: SceneEdge[] = [];
      let x = 0;
      const place = (v: number, depth: number): number => {
        const cs = kids.get(v) ?? [];
        const xs = cs.map((c) => place(c, depth + 1));
        const at = xs.length ? ((xs[0] ?? 0) + (xs[xs.length - 1] ?? 0)) / 2 : x++;
        nodes.push({ id: `u${v}`, label: String(v), x: at, y: depth * 1.2, shape: "circle" });
        for (const c of cs) edges.push({ id: `parent.${c}`, from: `u${c}`, to: `u${v}` });
        return at;
      };
      parent.forEach((p, i) => {
        if (p === i) place(i, 0);
      });
      const roots = parent.filter((p, i) => p === i).length;
      return {
        nodes,
        edges,
        alt: `${roots} sets; each node points to its parent; roots point to themselves.`,
      };
    };
    const find = function* (x: number, why: string): Generator<Yield, number, undefined> {
      const path: number[] = [];
      let r = x;
      while (parent[r] !== r) {
        path.push(r);
        r = parent[r] ?? r;
      }
      ops++;
      yield {
        line: 2,
        narration: `${why}: follow parents from ${x} up to the root ${r}.`,
        state: scene(),
        vars: { x, root: r },
        highlights: [...path.map((p) => hl(`u${p}`, "compare")), hl(`u${r}`, "active", "root")],
        counters: { finds: ops },
        action: {
          verb: "find",
          targets: [...path, r].map((v) => `node.u${v}`),
          detail: { x, root: r, path: [...path, r] },
        },
      };
      const moved = path.filter((p) => parent[p] !== r);
      for (const p of path) parent[p] = r;
      if (moved.length) {
        yield {
          line: 2,
          narration: `Path compression: ${moved.join(", ")} now point straight at ${r}.`,
          state: scene(),
          vars: { x, root: r },
          highlights: [...moved.map((p) => hl(`u${p}`, "change")), hl(`u${r}`, "active", "root")],
          counters: { finds: ops },
          action: {
            verb: "compress",
            targets: moved.map((v) => `node.u${v}`),
            detail: { root: r, moved },
          },
        };
      }
      return r;
    };
    yield {
      line: 5,
      narration: `${n} separate sets: every node is its own root.`,
      state: scene(),
      vars: {},
      highlights: [],
      counters: { finds: ops },
    };
    for (const [a, b] of unions) {
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const ra = yield* find(a, `union(${a}, ${b}) — find(${a})`);
      const rb = yield* find(b, `union(${a}, ${b}) — find(${b})`);
      if (ra === rb) {
        yield {
          line: 7,
          narration: `${a} and ${b} already share the root ${ra}: nothing to join.`,
          state: scene(),
          vars: { a, b },
          highlights: [hl(`u${ra}`, "done", "root")],
          counters: { finds: ops },
          action: {
            verb: "union",
            targets: [`node.u${ra}`],
            detail: { a, b, ra, rb, joined: false },
          },
        };
        continue;
      }
      parent[rb] = ra;
      yield {
        line: 7,
        narration: `Join the sets: root ${rb} now points to root ${ra}.`,
        state: scene(),
        vars: { a, b },
        highlights: [hl(`u${rb}`, "change"), hl(`u${ra}`, "active", "root")],
        counters: { finds: ops },
        action: {
          verb: "union",
          targets: [`node.u${rb}`, `node.u${ra}`],
          detail: { a, b, ra, rb, joined: true },
        },
      };
    }
    const roots = parent.filter((p, i) => p === i).length;
    yield {
      line: 8,
      narration: `${roots} set${roots === 1 ? "" : "s"} left.`,
      state: scene(),
      vars: { sets: roots },
      highlights: [],
      counters: { finds: ops },
    };
  },
};

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type GridInput = { rows: string[] };

const gridCode = [
  "function shortestPath(grid, start, end) {",
  "  const dist = new Map([[start, 0]]), queue = [start];",
  "  while (queue.length) {",
  "    const cell = queue.shift();",
  "    if (cell === end) return dist.get(cell);",
  "    for (const next of openNeighbours(grid, cell))",
  "      if (!dist.has(next)) { dist.set(next, dist.get(cell) + 1); queue.push(next); }",
  "  }",
  "  return -1;",
  "}",
];

/** BFS on a grid: distances spread out in waves from S until they reach E; then the path is traced back. */
export const gridBfs: Algorithm<GridInput, SceneState> = {
  meta: {
    id: "grid-shortest-path",
    topic: "graphs",
    title: "Shortest path on a grid (BFS)",
    complexity: { time: "O(rows × cols)", space: "O(rows × cols)" },
    code: { language: "ts", lines: gridCode },
  },
  *run({ rows }): Generator<Yield, void, undefined> {
    const h = rows.length;
    const w = Math.max(0, ...rows.map((r) => r.length));
    const at = (x: number, y: number) => rows[y]?.[x] ?? "#";
    let start: [number, number] = [0, 0];
    let end: [number, number] = [w - 1, h - 1];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (at(x, y) === "S") start = [x, y];
        if (at(x, y) === "E") end = [x, y];
      }
    }
    const key = (x: number, y: number) => `${x},${y}`;
    const dist = new Map<string, number>([[key(...start), 0]]);
    const prev = new Map<string, string>();
    const queue: [number, number][] = [start];
    let visits = 0;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const c = at(x, y);
          const d = dist.get(key(x, y));
          nodes.push({
            id: `c${x}-${y}`,
            label: c === "#" ? "█" : c === "S" || c === "E" ? c : d === undefined ? "" : String(d),
            x: x * 0.85,
            y: y * 0.85,
          });
        }
      }
      // The queue as a row under the grid, front first (the same channel graph BFS uses):
      // each entry carries its cell's distance, so the waves read left to right without colour.
      if (queue.length) {
        const qy = h * 0.85 + 0.5;
        nodes.push(caption("queue", "queue", 0, qy));
        queue.forEach(([qx, qy2], i) =>
          nodes.push({
            id: `q-c${qx}-${qy2}`,
            label: String(dist.get(key(qx, qy2)) ?? ""),
            x: 0.85 * (i + 1),
            y: qy,
          }),
        );
      }
      const waiting = queue.length
        ? ` Queue, front first: ${queue.map(([qx, qy2]) => dist.get(key(qx, qy2))).join(", ")}.`
        : "";
      return {
        nodes,
        edges: [],
        alt: `Grid ${w} by ${h}; ${dist.size} cells reached so far.${waiting}`,
      };
    };
    yield {
      line: 2,
      narration:
        "Start at S with distance 0. Walls (█) block the way; moves go up, down, left and right.",
      state: scene(),
      vars: {},
      highlights: [hl(`c${start[0]}-${start[1]}`, "active", "S")],
      counters: { visits },
    };
    let found = false;
    let lastExpanded: number | null = null;
    while (queue.length) {
      const [x, y] = queue.shift() ?? [0, 0];
      visits++;
      if (x === end[0] && y === end[1]) {
        found = true;
        break;
      }
      const fresh: [number, number][] = [];
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || at(nx, ny) === "#" || dist.has(key(nx, ny)))
          continue;
        dist.set(key(nx, ny), (dist.get(key(x, y)) ?? 0) + 1);
        prev.set(key(nx, ny), key(x, y));
        queue.push([nx, ny]);
        fresh.push([nx, ny]);
      }
      if (fresh.length) {
        const d = dist.get(key(x, y)) ?? 0;
        const ask =
          lastExpanded === null
            ? undefined
            : {
                question: `BFS just expanded a cell at distance ${lastExpanded}. The next cell it expands is at distance…`,
                choices: [`${lastExpanded} (the same wave)`, `${lastExpanded + 1} (the next wave)`],
                answer: d === lastExpanded ? 0 : 1,
                explanation:
                  "The queue is first in, first out: every cell at one distance leaves it before any cell one step further.",
              };
        lastExpanded = d;
        yield {
          predict: ask,
          line: 7,
          narration: `From the cell at distance ${dist.get(key(x, y))}, reach ${fresh.length} new cell${fresh.length === 1 ? "" : "s"} at distance ${(dist.get(key(x, y)) ?? 0) + 1}.`,
          state: scene(),
          vars: { distance: dist.get(key(x, y)) ?? 0, queued: queue.length },
          highlights: [
            hl(`c${x}-${y}`, "active"),
            ...fresh.map(([fx, fy]) => hl(`c${fx}-${fy}`, "change")),
            ...fresh.map(([fx, fy]) => hl(`q-c${fx}-${fy}`, "change")),
          ],
          counters: { visits },
        };
      }
    }
    if (!found) {
      yield {
        line: 9,
        narration: "The queue ran out before reaching E: there is no path.",
        state: scene(),
        vars: {},
        highlights: [hl(`c${end[0]}-${end[1]}`, "fail", "E")],
        counters: { visits },
      };
      return;
    }
    const path: string[] = [];
    let k: string | undefined = key(...end);
    while (k) {
      path.push(k);
      k = prev.get(k);
    }
    yield {
      line: 5,
      narration: `Reached E at distance ${dist.get(key(...end))}. Trace the path back through each cell's predecessor.`,
      state: scene(),
      vars: { length: dist.get(key(...end)) ?? 0 },
      highlights: path.map((p) => hl(`c${p.replace(",", "-")}`, "done")),
      counters: { visits },
    };
  },
};
