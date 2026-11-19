import type {
  Algorithm,
  ChartState,
  Highlight,
  SceneEdge,
  SceneNode,
  SceneState,
  StepYield,
} from "@shivumat/viz-core";
import { parseEdges } from "../graphs/graphs.js";
import { caption, hl } from "./common.js";
import type { OpsInput } from "./linear.js";

type Yield = StepYield<SceneState>;

// ---------------------------------------------------------------------------------------------
// Big-O growth

const growthCode = [
  "a[0];                                   // O(1): one step, whatever n is",
  "binarySearch(sorted, x);                // O(log n): halve the range each step",
  "for (const x of a) total += x;          // O(n): touch each item once",
  "mergeSort(a);                           // O(n log n): log n levels of n work",
  "for (const x of a) for (const y of a) …  // O(n²): every pair",
  "subsets(a);                             // O(2ⁿ): every subset",
];

const CLASSES: { id: string; label: string; f: (n: number) => number }[] = [
  { id: "1", label: "O(1)", f: () => 1 },
  { id: "log", label: "O(log n)", f: (n) => Math.log2(n) },
  { id: "n", label: "O(n)", f: (n) => n },
  { id: "nlog", label: "O(n log n)", f: (n) => n * Math.log2(n) },
  { id: "n2", label: "O(n²)", f: (n) => n * n },
  { id: "exp", label: "O(2ⁿ)", f: (n) => 2 ** n },
];

const round = (v: number) => Math.round(v * 10) / 10;

/** Six growth rates side by side; each step adds one to n so you can watch them pull apart. */
export const bigOGrowth: Algorithm<number, ChartState> = {
  meta: {
    id: "big-o-growth",
    topic: "complexity",
    title: "Big-O growth",
    complexity: { time: "how steps grow with n", space: "how memory grows with n" },
    code: { language: "ts", lines: growthCode },
  },
  *run(nMax): Generator<StepYield<ChartState>, void, undefined> {
    const top = nMax * nMax;
    const series = CLASSES.map((c) => ({
      id: c.id,
      label: c.label,
      values: Array.from({ length: nMax }, (_, i) => round(c.f(i + 1))),
    }));
    const state = (n: number): ChartState => ({
      chart: { n, yMax: top, xLabel: "input size n", yLabel: "steps", series },
      alt: `Steps at n = ${n}: ${CLASSES.map((c) => `${c.label} ${round(c.f(n))}`).join(", ")}.`,
    });
    let overtook = false;
    for (let n = 1; n <= nMax; n++) {
      const v = (id: string) => round(CLASSES.find((c) => c.id === id)?.f(n) ?? 0);
      const exp = 2 ** n;
      let narration: string;
      let focus = "exp";
      if (n === 1) {
        narration =
          "With one item, every algorithm does about one step. The differences only show as n grows.";
        focus = "1";
      } else if (!overtook && exp > n * n) {
        overtook = true;
        narration = `At n = ${n}, 2ⁿ (${exp}) passes n² (${n * n}) and never looks back.`;
      } else if (exp > top && 2 ** (n - 1) <= top) {
        narration = `2ⁿ leaves the chart at n = ${n}: ${exp.toLocaleString("en")} steps. Adding one item doubles the work.`;
      } else if (exp > top) {
        focus = "n2";
        narration = `n = ${n}: n² is ${n * n}, n log n is ${v("nlog")}, n is ${n}, log n is ${v("log")}. Doubling n quadruples n² but only adds 1 to log n.`;
      } else {
        narration = `n = ${n}: ${CLASSES.map((c) => `${c.label.replace(/^O\(|\)$/g, "")} = ${round(c.f(n)).toLocaleString("en")}`).join(", ")}.`;
      }
      yield {
        line: CLASSES.findIndex((c) => c.id === focus) + 1,
        narration,
        state: state(n),
        vars: { n, "log n": v("log"), "n log n": v("nlog"), "n²": n * n, "2ⁿ": exp },
        highlights: [{ target: `series.${focus}`, state: "active" }],
        counters: {},
      };
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Dynamic array

const dynCode = [
  "class DynamicArray {",
  "  data = new Array(1); size = 0;",
  "  push(x) {",
  "    if (this.size === this.data.length) {",
  "      const bigger = new Array(this.data.length * 2);  // double",
  "      for (let i = 0; i < this.size; i++) bigger[i] = this.data[i];",
  "      this.data = bigger;",
  "    }",
  "    this.data[this.size++] = x;",
  "  }",
  "  pop() { return this.data[--this.size]; }",
  "}",
];

/** A growable array: when it is full, allocate double the room and copy everything across. */
export const dynamicArray: Algorithm<OpsInput, SceneState> = {
  meta: {
    id: "dynamic-array",
    topic: "arrays",
    title: "Dynamic array (doubling)",
    complexity: { time: "O(1) amortised push; O(n) for the push that resizes", space: "O(n)" },
    code: { language: "ts", lines: dynCode },
  },
  *run({ ops }): Generator<Yield, void, undefined> {
    let gen = 0;
    let row = 0;
    let data: (string | undefined)[] = [undefined];
    let next: { gen: number; row: number; data: (string | undefined)[] } | undefined;
    let size = 0;
    let pushes = 0;
    let copies = 0;
    const slots = (g: number, r: number, d: readonly (string | undefined)[]): SceneNode[] => [
      ...d.map((_, i) => caption(`i${g}-${i}`, String(i), i * 0.95, r * 1.9 - 0.7)),
      ...d.map((v, i): SceneNode => ({
        id: `s${g}-${i}`,
        label: v ?? "",
        x: i * 0.95,
        y: r * 1.9,
      })),
    ];
    const scene = (): SceneState => ({
      nodes: [...slots(gen, row, data), ...(next ? slots(next.gen, next.row, next.data) : [])],
      edges: [],
      alt: `Array of capacity ${data.length} holding ${size}: ${data.slice(0, size).join(", ") || "nothing"}.${
        next ? ` Copying into a new array of capacity ${next.data.length}.` : ""
      }`,
    });
    const c = () => ({ pushes, copies });
    const vars = () => ({ size, capacity: data.length });
    yield {
      line: 2,
      narration: "Start with room for one item.",
      state: scene(),
      vars: vars(),
      highlights: [],
      counters: c(),
    };
    for (const op of ops) {
      if (op === "pop") {
        if (size === 0) {
          yield {
            line: 11,
            narration: "pop on an empty array: nothing to remove.",
            state: scene(),
            vars: vars(),
            highlights: [],
            counters: c(),
          };
          continue;
        }
        size--;
        const v = data[size];
        data = data.map((x, i) => (i === size ? undefined : x));
        yield {
          line: 11,
          narration: `pop returns ${v}. The capacity stays ${data.length}; only the size shrinks.`,
          state: scene(),
          vars: vars(),
          highlights: [hl(`s${gen}-${size}`, "change", "freed")],
          counters: c(),
        };
        continue;
      }
      pushes++;
      if (size === data.length) {
        const cap = data.length * 2;
        next = { gen: gen + 1, row: 1 - row, data: Array.from({ length: cap }, () => undefined) };
        yield {
          line: 5,
          narration: `Full (${size} of ${data.length}) and ${op} needs a slot: allocate a new array of ${cap}.`,
          state: scene(),
          vars: vars(),
          highlights: data.map((_, i) => hl(`s${gen}-${i}`, "evidence")),
          counters: c(),
        };
        for (let i = 0; i < size; i++) {
          next.data[i] = data[i];
          copies++;
          yield {
            line: 6,
            narration: `Copy ${data[i]} from slot ${i} to the new array.`,
            state: scene(),
            vars: vars(),
            highlights: [hl(`s${gen}-${i}`, "compare"), hl(`s${next.gen}-${i}`, "change")],
            counters: c(),
          };
        }
        gen = next.gen;
        row = next.row;
        data = next.data;
        next = undefined;
        yield {
          line: 7,
          narration: `Switch to the new array and free the old one. That push cost ${size} copies, but the next ${size - 1} pushes cost none.`,
          state: scene(),
          vars: vars(),
          highlights: [],
          counters: c(),
        };
      }
      data = data.map((x, i) => (i === size ? op : x));
      size++;
      yield {
        line: 9,
        narration: `Write ${op} into slot ${size - 1}.`,
        state: scene(),
        vars: vars(),
        highlights: [hl(`s${gen}-${size - 1}`, "change", "size−1")],
        counters: c(),
      };
    }
    yield {
      line: 12,
      narration: `${pushes} pushes cost ${copies} copies in all: fewer than two copies per push on average, because each doubling pays for the pushes that filled it.`,
      state: scene(),
      vars: vars(),
      highlights: data.slice(0, size).map((_, i) => hl(`s${gen}-${i}`, "done")),
      counters: c(),
    };
  },
};

// ---------------------------------------------------------------------------------------------
// LRU cache

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type LruInput = { keys: number[]; capacity: number };

const lruCode = [
  "class LRUCache {",
  "  map = new Map<number, ListNode>();  // key → node: O(1) lookup",
  "  list = new DoublyLinkedList();       // front = most recently used",
  "  get(key) {",
  "    const node = this.map.get(key);",
  "    if (!node) return miss(key);",
  "    this.list.moveToFront(node);        // hit: O(1) unlink and relink",
  "  }",
  "  add(key) {",
  "    if (this.map.size === this.capacity) this.map.delete(this.list.popBack().key);",
  "    this.map.set(key, this.list.pushFront(key));",
  "  }",
  "}",
];

/** LRU cache: a hash map finds a key's node in O(1); a doubly linked list keeps recency order. */
export const lruCache: Algorithm<LruInput, SceneState> = {
  meta: {
    id: "lru-cache",
    topic: "linked-lists",
    title: "LRU cache (doubly linked list + map)",
    complexity: { time: "O(1) per access", space: "O(capacity)" },
    code: { language: "ts", lines: lruCode },
  },
  *run({ keys, capacity }): Generator<Yield, void, undefined> {
    const order: number[] = [];
    let hits = 0;
    let misses = 0;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [
        caption("front", "most recent", 0, -0.75),
        ...(order.length > 1 ? [caption("back", "least recent", order.length - 1, -0.75)] : []),
        ...order.map((k, i): SceneNode => ({ id: `k${k}`, label: String(k), x: i, y: 0 })),
        caption("map", "map", -1.2, 1.7),
        ...[...order]
          .sort((a, b) => a - b)
          .map((k, i): SceneNode => ({ id: `m${k}`, label: `${k}→•`, x: i, y: 1.7, shape: "box" })),
      ];
      const edges: SceneEdge[] = order.slice(1).map((k, i) => ({
        id: `e${order[i]}-${k}`,
        from: `k${order[i]}`,
        to: `k${k}`,
        label: "⇄",
        undirected: true,
      }));
      return {
        nodes,
        edges,
        alt: `Cache of ${capacity}, most recent first: ${order.join(", ") || "empty"}.`,
      };
    };
    const c = () => ({ hits, misses });
    yield {
      line: 1,
      narration: `An empty cache with room for ${capacity}. Each number below is an access to that key.`,
      state: scene(),
      vars: { size: 0 },
      highlights: [],
      counters: c(),
    };
    for (const key of keys) {
      const at = order.indexOf(key);
      if (at >= 0) {
        hits++;
        yield {
          line: 5,
          narration: `Access ${key}: the map finds its node directly, no walking the list. A hit.`,
          state: scene(),
          vars: { key, size: order.length },
          highlights: [hl(`m${key}`, "compare", "lookup"), hl(`k${key}`, "active", "hit")],
          counters: c(),
        };
        if (at > 0) {
          order.splice(at, 1);
          order.unshift(key);
          yield {
            line: 7,
            narration: `Unlink ${key} from its neighbours and relink it at the front: a few pointer changes.`,
            state: scene(),
            vars: { key, size: order.length },
            highlights: [hl(`k${key}`, "change", "front")],
            counters: c(),
          };
        }
        continue;
      }
      misses++;
      if (order.length === capacity) {
        const victim = order.at(-1) ?? 0;
        yield {
          line: 10,
          narration: `Access ${key}: a miss, and the cache is full. Evict ${victim}, the least recently used.`,
          state: scene(),
          vars: { key, size: order.length },
          highlights: [hl(`k${victim}`, "fail", "evict"), hl(`m${victim}`, "fail")],
          counters: c(),
        };
        order.pop();
      }
      order.unshift(key);
      yield {
        line: 11,
        narration: `Add ${key} at the front and point the map at its node.`,
        state: scene(),
        vars: { key, size: order.length },
        highlights: [hl(`k${key}`, "change", "new"), hl(`m${key}`, "change")],
        counters: c(),
      };
    }
    yield {
      line: 13,
      narration: `${hits} hit${hits === 1 ? "" : "s"} and ${misses} miss${misses === 1 ? "" : "es"}. Final order, most recent first: ${order.join(", ")}.`,
      state: scene(),
      vars: { size: order.length },
      highlights: order.map((k) => hl(`k${k}`, "done")),
      counters: c(),
    };
  },
};

// ---------------------------------------------------------------------------------------------
// Deque on a circular buffer

const DEQUE_CAP = 8;
const dequeCode = [
  "class Deque {",
  "  buf = new Array(8); head = 0; size = 0;",
  "  push(x)    { this.buf[(this.head + this.size++) % 8] = x; }",
  "  unshift(x) { this.head = (this.head + 7) % 8; this.buf[this.head] = x; this.size++; }",
  "  pop()      { return this.buf[(this.head + --this.size) % 8]; }",
  "  shift()    { const x = this.buf[this.head]; this.head = (this.head + 1) % 8; this.size--; return x; }",
  "}",
];

/** Double-ended queue on a ring: both ends move in O(1) by stepping an index round the circle. */
export const deque: Algorithm<OpsInput, SceneState> = {
  meta: {
    id: "deque",
    topic: "stacks-and-queues",
    title: "Deque (circular buffer, both ends)",
    complexity: { time: "O(1) at either end", space: "O(capacity)" },
    code: { language: "ts", lines: dequeCode },
  },
  *run({ ops }): Generator<Yield, void, undefined> {
    const buf: (string | null)[] = Array.from({ length: DEQUE_CAP }, () => null);
    let head = 0;
    let size = 0;
    let operations = 0;
    const at = (i: number) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / DEQUE_CAP;
      return { x: 2 + 1.7 * Math.cos(angle), y: 1.9 + 1.7 * Math.sin(angle) };
    };
    const scene = (): SceneState => ({
      nodes: buf.map((v, i): SceneNode => ({
        id: `slot${i}`,
        label: v ?? "·",
        ...at(i),
        shape: "circle",
      })),
      edges: [],
      alt: `Ring of ${DEQUE_CAP}; front to back: ${
        Array.from({ length: size }, (_, k) => buf[(head + k) % DEQUE_CAP]).join(", ") || "empty"
      }.`,
    });
    const ends = (): Highlight[] => {
      if (size === 0) return [hl(`slot${head}`, "evidence", "empty")];
      const tail = (head + size - 1) % DEQUE_CAP;
      return tail === head
        ? [hl(`slot${head}`, "active", "front/back")]
        : [hl(`slot${head}`, "active", "front"), hl(`slot${tail}`, "active", "back")];
    };
    yield {
      line: 2,
      narration: `An empty ring of ${DEQUE_CAP}. push and pop work at the back; unshift and shift at the front.`,
      state: scene(),
      vars: { head, size },
      highlights: ends(),
      counters: { operations },
    };
    for (const raw of ops) {
      operations++;
      const [op = "", value = ""] = raw.split(/\s+/);
      if ((op === "push" || op === "unshift") && size === DEQUE_CAP) {
        yield {
          line: op === "push" ? 3 : 4,
          narration: `Full: no room to ${op} ${value}.`,
          state: scene(),
          vars: { head, size },
          highlights: [...ends(), ...buf.map((_, i) => hl(`slot${i}`, "fail"))],
          counters: { operations },
        };
        continue;
      }
      if ((op === "pop" || op === "shift") && size === 0) {
        yield {
          line: op === "pop" ? 5 : 6,
          narration: `${op} on an empty deque: nothing to remove.`,
          state: scene(),
          vars: { head, size },
          highlights: ends(),
          counters: { operations },
        };
        continue;
      }
      let slot: number;
      let text: string;
      if (op === "push") {
        slot = (head + size) % DEQUE_CAP;
        buf[slot] = value;
        size++;
        text = `push ${value}: write it just after the back, at slot ${slot}.`;
      } else if (op === "unshift") {
        head = (head + DEQUE_CAP - 1) % DEQUE_CAP;
        slot = head;
        buf[slot] = value;
        size++;
        text = `unshift ${value}: step the front back one (wrapping round) to slot ${slot} and write it there.`;
      } else if (op === "pop") {
        slot = (head + size - 1) % DEQUE_CAP;
        text = `pop returns ${buf[slot]} from the back, slot ${slot}.`;
        buf[slot] = null;
        size--;
      } else {
        slot = head;
        text = `shift returns ${buf[slot]} from the front, slot ${slot}; the front moves on.`;
        buf[slot] = null;
        head = (head + 1) % DEQUE_CAP;
        size--;
      }
      yield {
        line: { push: 3, unshift: 4, pop: 5, shift: 6 }[op] ?? 1,
        narration: text,
        state: scene(),
        vars: { head, size },
        highlights: [...ends(), hl(`slot${slot}`, "change")],
        counters: { operations },
      };
    }
    yield {
      line: 7,
      narration: `Done. Front to back: ${Array.from({ length: size }, (_, k) => buf[(head + k) % DEQUE_CAP]).join(", ") || "empty"}.`,
      state: scene(),
      vars: { head, size },
      highlights: ends(),
      counters: { operations },
    };
  },
};

// ---------------------------------------------------------------------------------------------
// Rehashing

const rehashCode = [
  "function insert(table, key) {",
  "  if ((table.count + 1) / table.slots.length > 0.75) table = rehash(table);",
  "  let i = key % table.slots.length;",
  "  while (table.slots[i] !== undefined) i = (i + 1) % table.slots.length;  // probe",
  "  table.slots[i] = key; table.count++;",
  "}",
  "function rehash(table) {",
  "  const bigger = emptyTable(table.slots.length * 2);",
  "  for (const key of table.slots) if (key !== undefined) insert(bigger, key);",
  "  return bigger;",
  "}",
];

/** Linear probing that keeps the load under 75%: when it would pass, double the table and reinsert. */
export const hashRehash: Algorithm<number[], SceneState> = {
  meta: {
    id: "hash-rehash",
    topic: "hashing",
    title: "Hash table: rehashing to grow",
    complexity: { time: "O(1) amortised insert", space: "O(n)" },
    code: { language: "ts", lines: rehashCode },
  },
  *run(keys): Generator<Yield, void, undefined> {
    let gen = 0;
    let row = 0;
    let slots: (number | undefined)[] = Array.from({ length: 4 }, () => undefined);
    // Key tokens keep their identity (k<index>) so they slide from the old table to the new one.
    const where = new Map<number, { gen: number; slot: number }>();
    let next: { gen: number; row: number; slots: (number | undefined)[] } | undefined;
    let probes = 0;
    let moves = 0;
    const Y = (r: number) => r * 2.1;
    const table = (g: number, r: number, s: readonly (number | undefined)[]): SceneNode[] => [
      ...s.map((_, i) => caption(`i${g}-${i}`, String(i), i * 0.95, Y(r) - 0.7)),
      ...s.map((_, i): SceneNode => ({ id: `t${g}-${i}`, label: "", x: i * 0.95, y: Y(r) })),
    ];
    const scene = (): SceneState => {
      const rowOf = (g: number) => (g === gen ? row : (next?.row ?? row));
      return {
        nodes: [
          ...table(gen, row, slots),
          ...(next ? table(next.gen, next.row, next.slots) : []),
          ...[...where.entries()].map(([k, p]): SceneNode => ({
            id: `k${k}`,
            label: String(keys[k]),
            x: p.slot * 0.95,
            y: Y(rowOf(p.gen)),
            shape: "circle",
          })),
        ],
        edges: [],
        alt: `Table of ${slots.length} slots: ${slots.map((v) => v ?? "empty").join(", ")}.${
          next ? ` Rehashing into ${next.slots.length} slots.` : ""
        }`,
      };
    };
    const c = () => ({ probes, moves });
    const place = (s: (number | undefined)[], key: number): { slot: number; path: number[] } => {
      const path: number[] = [];
      let i = key % s.length;
      while (s[i] !== undefined) {
        path.push(i);
        i = (i + 1) % s.length;
      }
      return { slot: i, path };
    };
    yield {
      line: 1,
      narration:
        "A table of 4 slots. Keep it under 75% full by doubling when an insert would pass that.",
      state: scene(),
      vars: { count: 0, load: "0%" },
      highlights: [],
      counters: c(),
    };
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k] ?? 0;
      const count = where.size;
      if ((count + 1) / slots.length > 0.75) {
        const m = slots.length * 2;
        next = { gen: gen + 1, row: 1 - row, slots: Array.from({ length: m }, () => undefined) };
        yield {
          line: 2,
          narration: `Inserting ${key} would make ${count + 1} of ${slots.length} slots full (${Math.round(((count + 1) / slots.length) * 100)}%). Grow to ${m} slots and reinsert every key.`,
          state: scene(),
          vars: { count, load: `${Math.round((count / slots.length) * 100)}%` },
          highlights: [],
          counters: c(),
        };
        const old = [...where.entries()].sort((a, b) => a[1].slot - b[1].slot);
        for (const [idx] of old) {
          const v = keys[idx] ?? 0;
          const { slot, path } = place(next.slots, v);
          probes += path.length + 1;
          moves++;
          next.slots[slot] = v;
          where.set(idx, { gen: next.gen, slot });
          yield {
            line: 9,
            narration: `${v} mod ${m} = ${v % m}${path.length ? `, taken, so it probes on to slot ${slot}` : ""}. It moves to slot ${slot}.`,
            state: scene(),
            vars: { count, load: `${Math.round((count / m) * 100)}%` },
            highlights: [
              hl(`k${idx}`, "change"),
              ...path.map((p) => hl(`t${next?.gen}-${p}`, "compare")),
            ],
            counters: c(),
          };
        }
        gen = next.gen;
        row = next.row;
        slots = next.slots;
        next = undefined;
      }
      const { slot, path } = place(slots, key);
      probes += path.length + 1;
      slots[slot] = key;
      where.set(k, { gen, slot });
      yield {
        line: path.length ? 4 : 5,
        narration: `${key} mod ${slots.length} = ${key % slots.length}${path.length ? `, taken; probe to slot ${slot}` : ""}. Store it.`,
        state: scene(),
        vars: { count: where.size, load: `${Math.round((where.size / slots.length) * 100)}%` },
        highlights: [hl(`k${k}`, "change"), ...path.map((p) => hl(`t${gen}-${p}`, "compare"))],
        counters: c(),
      };
    }
    yield {
      line: 6,
      narration: `${keys.length} keys in ${slots.length} slots. Each rehash moved every key, but the doublings make that under one move per insert on average (${moves} moves for ${keys.length} inserts).`,
      state: scene(),
      vars: { count: where.size, load: `${Math.round((where.size / slots.length) * 100)}%` },
      highlights: [...where.keys()].map((k) => hl(`k${k}`, "done")),
      counters: c(),
    };
  },
};

// ---------------------------------------------------------------------------------------------
// Adjacency list vs matrix

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type EdgesInput = { edges: string[] };

const reprCode = [
  "const list = new Map(nodes.map((v) => [v, []]));        // V lists",
  "const matrix = nodes.map(() => nodes.map(() => 0));     // V × V cells",
  "for (const [a, b] of edges) {",
  "  list.get(a).push(b); list.get(b).push(a);              // 2 entries per edge",
  "  matrix[a][b] = matrix[b][a] = 1;",
  "}",
  "// Is a–b an edge?  list: scan a's neighbours.  matrix: one lookup.",
];

/** One graph, two representations, built edge by edge: lists grow with edges, the matrix is always V². */
export const graphRepresentations: Algorithm<EdgesInput, SceneState> = {
  meta: {
    id: "adjacency-list-vs-matrix",
    topic: "graphs",
    title: "Adjacency list vs matrix",
    complexity: {
      time: "list: O(degree) edge check; matrix: O(1)",
      space: "list: O(V + E); matrix: O(V²)",
    },
    code: { language: "ts", lines: reprCode },
  },
  *run({ edges }): Generator<Yield, void, undefined> {
    const { nodes, list } = parseEdges(edges);
    const v = nodes.length;
    const adj = new Map(nodes.map((n) => [n, [] as string[]]));
    const seen = new Set<string>();
    const center = { x: 1.6, y: 1.6 };
    const pos = new Map(
      nodes.map((n, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, v);
        return [n, { x: center.x + 1.4 * Math.cos(a), y: center.y + 1.4 * Math.sin(a) }];
      }),
    );
    const LX = 4.4;
    const MY = 4.6;
    const S = 0.75;
    let entries = 0;
    const scene = (): SceneState => {
      const out: SceneNode[] = [
        ...nodes.map((n): SceneNode => ({
          id: `g${n}`,
          label: n,
          ...(pos.get(n) ?? center),
          shape: "circle",
        })),
        caption("list", "adjacency list", LX + 1.4, -0.3),
        ...nodes.flatMap((n, r): SceneNode[] => [
          caption(`l${n}`, `${n} →`, LX, 0.5 + r * 0.7),
          ...(adj.get(n) ?? []).map((m, k): SceneNode => ({
            id: `l${n}-${m}`,
            label: m,
            x: LX + 0.9 + k * 0.8,
            y: 0.5 + r * 0.7,
          })),
        ]),
        caption("matrix", "adjacency matrix", -0.4, MY - 0.9),
        ...nodes.map((n, j) => caption(`mc${n}`, n, 0.6 + j * S, MY - 0.45)),
        ...nodes.map((n, i) => caption(`mr${n}`, n, 0, MY + 0.2 + i * S)),
        ...nodes.flatMap((a, i) =>
          nodes.map((b, j): SceneNode => ({
            id: `x${a}-${b}`,
            label: seen.has(`${a}-${b}`) ? "1" : "0",
            x: 0.6 + j * S,
            y: MY + 0.2 + i * S,
          })),
        ),
      ];
      const lines: SceneEdge[] = list
        .filter((e) => seen.has(`${e.a}-${e.b}`))
        .map((e) => ({ id: `e${e.a}-${e.b}`, from: `g${e.a}`, to: `g${e.b}`, undirected: true }));
      return {
        nodes: out,
        edges: lines,
        alt: `${v} nodes, ${seen.size / 2} edges so far. List: ${nodes.map((n) => `${n}: ${(adj.get(n) ?? []).join(" ") || "none"}`).join("; ")}.`,
      };
    };
    const c = () => ({ "list entries": entries, "matrix cells": v * v });
    yield {
      line: 2,
      narration: `${v} nodes. The lists start empty; the matrix already has ${v} × ${v} = ${v * v} cells, all 0.`,
      state: scene(),
      vars: { edges: 0 },
      highlights: [],
      counters: c(),
    };
    for (const e of list) {
      if (seen.has(`${e.a}-${e.b}`)) continue;
      seen.add(`${e.a}-${e.b}`);
      seen.add(`${e.b}-${e.a}`);
      adj.get(e.a)?.push(e.b);
      adj.get(e.b)?.push(e.a);
      entries += 2;
      yield {
        line: 4,
        narration: `Edge ${e.a}–${e.b}: add ${e.b} to ${e.a}'s list and ${e.a} to ${e.b}'s, and set two matrix cells to 1.`,
        state: scene(),
        vars: { edges: seen.size / 2 },
        highlights: [
          { target: `edge.e${e.a}-${e.b}`, state: "change" },
          hl(`l${e.a}-${e.b}`, "change"),
          hl(`l${e.b}-${e.a}`, "change"),
          hl(`x${e.a}-${e.b}`, "change"),
          hl(`x${e.b}-${e.a}`, "change"),
        ],
        counters: c(),
      };
    }
    const [a = "", b = ""] = nodes;
    const has = seen.has(`${a}-${b}`);
    yield {
      line: 7,
      narration: `Done: ${entries} list entries against ${v * v} matrix cells. Is ${a}–${b} an edge? The matrix answers with one cell; the list scans ${a}'s ${(adj.get(a) ?? []).length} neighbour${(adj.get(a) ?? []).length === 1 ? "" : "s"}. ${has ? "Yes." : "No."}`,
      state: scene(),
      vars: { edges: seen.size / 2 },
      highlights: [
        hl(`x${a}-${b}`, "compare"),
        ...(adj.get(a) ?? []).map((m) => hl(`l${a}-${m}`, "evidence")),
      ],
      counters: c(),
    };
  },
};
