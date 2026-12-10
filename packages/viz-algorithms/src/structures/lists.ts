import type { Algorithm, SceneEdge, SceneNode, SceneState, StepYield } from "@shivumat/viz-core";
import { caption, hl } from "./common.js";

type Yield = StepYield<SceneState>;

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type ListTargetInput = { values: number[]; target: number };
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type TwoListsInput = { a: number[]; b: number[] };

interface Cell {
  id: string;
  value: number;
}

/** A singly linked list in a row, ending in a null circle. */
function rowScene(cells: readonly Cell[], y = 0, extra: SceneNode[] = []): SceneState {
  const nodes: SceneNode[] = [
    ...cells.map((c, i): SceneNode => ({ id: c.id, label: String(c.value), x: i, y })),
    { id: "null", label: "null", x: cells.length, y, shape: "circle" },
    ...extra,
  ];
  const edges: SceneEdge[] = cells.map((c, i) => ({
    id: `next.${c.id}`,
    from: c.id,
    to: cells[i + 1]?.id ?? "null",
  }));
  return { nodes, edges, alt: `List: ${cells.map((c) => c.value).join(" → ") || "empty"} → null.` };
}

const insertCode = [
  "function insertSorted(head: Node | null, v: number) {",
  "  const node = new Node(v);",
  "  if (!head || v < head.value) { node.next = head; return node; }",
  "  let cur = head;",
  "  while (cur.next && cur.next.value < v) cur = cur.next;",
  "  node.next = cur.next; cur.next = node;",
  "  return head;",
  "}",
];

/** Insert into a sorted linked list: walk to the last node smaller than the value, then relink two pointers. */
export const listInsertSorted: Algorithm<ListTargetInput, SceneState> = {
  meta: {
    id: "linked-list-insert",
    topic: "linked-lists",
    title: "Insert into a sorted linked list",
    complexity: { time: "O(n)", space: "O(1)" },
    code: { language: "ts", lines: insertCode },
  },
  *run({ values, target }): Generator<Yield, void, undefined> {
    const cells: Cell[] = [...values]
      .sort((x, y) => x - y)
      .map((v, i) => ({ id: `n${i}`, value: v }));
    const fresh: Cell = { id: "new", value: target };
    let comparisons = 0;
    const floating = (x: number): SceneNode[] => [
      { id: fresh.id, label: String(target), x, y: -1.2 },
    ];
    yield {
      line: 2,
      narration: `Insert ${target} into the sorted list.`,
      state: rowScene(cells, 0, floating(0)),
      vars: { v: target },
      highlights: [hl("new", "change", "new")],
      counters: { comparisons },
    };
    let pos = 0;
    while (pos < cells.length && (cells[pos]?.value ?? 0) < target) {
      comparisons++;
      yield {
        line: 5,
        narration: `${cells[pos]?.value} < ${target}: keep walking.`,
        state: rowScene(cells, 0, floating(pos)),
        vars: { v: target, cur: cells[pos]?.value ?? null },
        highlights: [hl(cells[pos]?.id ?? "", "compare", "cur"), hl("new", "change")],
        counters: { comparisons },
      };
      pos++;
    }
    if (pos < cells.length) comparisons++;
    yield {
      line: 6,
      narration:
        pos === 0
          ? `${target} is smallest: it becomes the new head.`
          : `${target} goes after ${cells[pos - 1]?.value}${pos < cells.length ? ` and before ${cells[pos]?.value}` : ", at the end"}. Relink two pointers.`,
      state: rowScene(cells, 0, floating(pos - 0.5)),
      vars: { v: target },
      highlights: [hl("new", "change", "new")],
      counters: { comparisons },
    };
    cells.splice(pos, 0, fresh);
    yield {
      line: 7,
      narration: `Inserted. The list is still sorted: ${cells.map((c) => c.value).join(" → ")}.`,
      state: rowScene(cells),
      vars: { v: target },
      highlights: cells.map((c) => hl(c.id, c.id === "new" ? "change" : "done")),
      counters: { comparisons },
    };
  },
};

const deleteCode = [
  "function remove(head: Node | null, v: number) {",
  "  if (head?.value === v) return head.next;",
  "  let cur = head;",
  "  while (cur?.next && cur.next.value !== v) cur = cur.next;",
  "  if (cur?.next) cur.next = cur.next.next;",
  "  return head;",
  "}",
];

/** Delete the first node with a value: point its predecessor past it. */
export const listDelete: Algorithm<ListTargetInput, SceneState> = {
  meta: {
    id: "linked-list-delete",
    topic: "linked-lists",
    title: "Delete from a linked list",
    complexity: { time: "O(n)", space: "O(1)" },
    code: { language: "ts", lines: deleteCode },
  },
  *run({ values, target }): Generator<Yield, void, undefined> {
    const cells: Cell[] = values.map((v, i) => ({ id: `n${i}`, value: v }));
    let comparisons = 0;
    yield {
      line: 1,
      narration: `Delete the first ${target} from the list.`,
      state: rowScene(cells),
      vars: { v: target },
      highlights: [],
      counters: { comparisons },
    };
    for (let i = 0; i < cells.length; i++) {
      comparisons++;
      const cell = cells[i];
      if (!cell) break;
      if (cell.value === target) {
        yield {
          line: i === 0 ? 2 : 5,
          narration:
            i === 0
              ? `The head is ${target}: the new head is the next node.`
              : `Found ${target}. The node before it is ${cells[i - 1]?.value}.`,
          state: rowScene(cells),
          vars: { v: target },
          highlights: [
            hl(cell.id, "fail", "delete"),
            ...(i > 0 ? [hl(cells[i - 1]?.id ?? "", "active", "prev")] : []),
          ],
          counters: { comparisons },
        };
        const prev = cells[i - 1];
        if (prev) {
          // The relink, before the node goes: it drops below the row and prev's arrow jumps past it.
          const relinked = rowScene(cells);
          const nextId = cells[i + 1]?.id ?? "null";
          relinked.nodes = relinked.nodes.map((n) => (n.id === cell.id ? { ...n, y: 1 } : n));
          relinked.edges = relinked.edges.map((e) =>
            e.id === `next.${prev.id}` ? { ...e, to: nextId } : e,
          );
          yield {
            line: 5,
            narration: `${prev.value}.next now skips ${target} and points at ${cells[i + 1]?.value ?? "null"}. Nothing points at ${target} any more.`,
            state: relinked,
            vars: { v: target },
            highlights: [
              hl(cell.id, "fail", "delete"),
              hl(prev.id, "active", "prev"),
              { target: `edge.next.${prev.id}`, state: "change" },
            ],
            counters: { comparisons },
          };
        }
        cells.splice(i, 1);
        yield {
          line: 6,
          narration: `Removed. ${cells.map((c) => c.value).join(" → ") || "The list is empty"}.`,
          state: rowScene(cells),
          vars: { v: target },
          highlights: cells.map((c) => hl(c.id, "done")),
          counters: { comparisons },
        };
        return;
      }
      yield {
        line: 4,
        narration: `${cell.value} is not ${target}: move on.`,
        state: rowScene(cells),
        vars: { v: target, cur: cell.value },
        highlights: [hl(cell.id, "compare", "cur")],
        counters: { comparisons },
      };
    }
    yield {
      line: 6,
      narration: `${target} is not in the list: nothing to delete.`,
      state: rowScene(cells),
      vars: { v: target },
      highlights: [],
      counters: { comparisons },
    };
  },
};

const cycleCode = [
  "function hasCycle(head: Node | null) {",
  "  let slow = head, fast = head;",
  "  while (fast && fast.next) {",
  "    slow = slow!.next; fast = fast.next.next;",
  "    if (slow === fast) return true;",
  "  }",
  "  return false;",
  "}",
];

/**
 * Floyd's cycle detection: a slow pointer moves one step, a fast one two. If the list loops,
 * fast laps slow and they meet; if not, fast falls off the end. `target` is the index the
 * last node points back to (-1 for no cycle).
 */
export const listCycle: Algorithm<ListTargetInput, SceneState> = {
  meta: {
    id: "linked-list-cycle",
    topic: "linked-lists",
    title: "Detect a cycle (tortoise and hare)",
    complexity: { time: "O(n)", space: "O(1)" },
    code: { language: "ts", lines: cycleCode },
  },
  *run({ values, target }): Generator<Yield, void, undefined> {
    const n = values.length;
    const loopTo = target >= 0 && target < n ? target : -1;
    const ids = values.map((_, i) => `n${i}`);
    // The loop sits on a ring that starts where the back pointer lands, so the back edge
    // is just the last short arrow around the ring.
    const m = loopTo >= 0 ? n - loopTo : 0;
    const radius = Math.max(0.6, (m * 1.15) / (2 * Math.PI));
    const nodes: SceneNode[] = values.map((v, i): SceneNode => {
      if (loopTo >= 0 && i >= loopTo) {
        const angle = Math.PI - (2 * Math.PI * (i - loopTo)) / m;
        return {
          id: ids[i] ?? "",
          label: String(v),
          x: loopTo + radius + radius * Math.cos(angle),
          y: -radius * Math.sin(angle),
        };
      }
      return { id: ids[i] ?? "", label: String(v), x: i, y: 0 };
    });
    if (loopTo < 0) nodes.push({ id: "null", label: "null", x: n, y: 0, shape: "circle" });
    const nextOf = (i: number) => (i + 1 < n ? i + 1 : loopTo >= 0 ? loopTo : -1);
    const edges: SceneEdge[] = ids.map((id, i) => ({
      id: `next.${id}`,
      from: id,
      to: nextOf(i) >= 0 ? (ids[nextOf(i)] ?? "null") : "null",
    }));
    const scene: SceneState = {
      nodes,
      edges,
      alt: `List ${values.join(" → ")}${loopTo >= 0 ? `, and the last node points back to ${values[loopTo]}` : " → null"}.`,
    };

    let slow = 0;
    let fast = 0;
    let moves = 0;
    const marks = () =>
      slow === fast
        ? [hl(ids[slow] ?? "", "change", "slow=fast")]
        : [hl(ids[slow] ?? "", "active", "slow"), hl(ids[fast] ?? "", "compare", "fast")];
    yield {
      line: 2,
      narration: "Both pointers start at the head.",
      state: scene,
      vars: { slow: values[0] ?? null, fast: values[0] ?? null },
      highlights: n ? marks() : [],
      counters: { moves },
    };
    while (n > 0) {
      const f1 = nextOf(fast);
      const f2 = f1 >= 0 ? nextOf(f1) : -1;
      if (f1 < 0 || f2 < 0) {
        yield {
          line: 7,
          narration: "Fast reached the end (null): there is no cycle.",
          state: scene,
          vars: { slow: values[slow] ?? null },
          highlights: [
            hl(ids[fast] ?? "", "done", "fast"),
            ...(loopTo < 0 ? [hl("null", "done")] : []),
          ],
          counters: { moves },
        };
        return;
      }
      slow = nextOf(slow);
      fast = f2;
      moves += 3;
      if (slow === fast) {
        yield {
          line: 5,
          narration: `Slow and fast meet at ${values[slow]}: the list has a cycle.`,
          state: scene,
          vars: { slow: values[slow] ?? null, fast: values[fast] ?? null },
          highlights: [hl(ids[slow] ?? "", "fail", "meet")],
          counters: { moves },
        };
        return;
      }
      yield {
        line: 4,
        narration: `Slow moves one step to ${values[slow]}; fast moves two to ${values[fast]}.`,
        state: scene,
        vars: { slow: values[slow] ?? null, fast: values[fast] ?? null },
        highlights: marks(),
        counters: { moves },
      };
    }
  },
};

const mergeCode = [
  "function merge(a: Node | null, b: Node | null) {",
  "  const dummy = new Node(0); let tail = dummy;",
  "  while (a && b) {",
  "    if (a.value <= b.value) { tail.next = a; a = a.next; }",
  "    else { tail.next = b; b = b.next; }",
  "    tail = tail.next;",
  "  }",
  "  tail.next = a ?? b;",
  "  return dummy.next;",
  "}",
];

/** Merge two sorted lists: repeatedly take the smaller head; the merged list grows in its own row. */
export const listMerge: Algorithm<TwoListsInput, SceneState> = {
  meta: {
    id: "merge-sorted-lists",
    topic: "linked-lists",
    title: "Merge two sorted lists",
    complexity: { time: "O(n + m)", space: "O(1)" },
    code: { language: "ts", lines: mergeCode },
  },
  *run({ a, b }): Generator<Yield, void, undefined> {
    const A: Cell[] = [...a].sort((x, y) => x - y).map((v, i) => ({ id: `a${i}`, value: v }));
    const B: Cell[] = [...b].sort((x, y) => x - y).map((v, i) => ({ id: `b${i}`, value: v }));
    const out: Cell[] = [];
    let i = 0;
    let j = 0;
    let comparisons = 0;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [
        caption("a", "list a", -1.3, 0),
        caption("b", "list b", -1.3, 1.2),
        caption("m", "merged", -1.3, 2.6),
      ];
      const edges: SceneEdge[] = [];
      const row = (cells: Cell[], from: number, y: number) =>
        cells.slice(from).forEach((c, k, rest) => {
          nodes.push({ id: c.id, label: String(c.value), x: from + k, y });
          const nxt = rest[k + 1];
          if (nxt) edges.push({ id: `next.${c.id}`, from: c.id, to: nxt.id });
        });
      row(A, i, 0);
      row(B, j, 1.2);
      out.forEach((c, k) => {
        nodes.push({ id: c.id, label: String(c.value), x: k, y: 2.6 });
        const nxt = out[k + 1];
        if (nxt) edges.push({ id: `next.${c.id}`, from: c.id, to: nxt.id });
      });
      return {
        nodes,
        edges,
        alt: `Merged so far: ${out.map((c) => c.value).join(", ") || "nothing"}.`,
      };
    };
    yield {
      line: 2,
      narration: "Merge two sorted lists by always taking the smaller head.",
      state: scene(),
      vars: {},
      highlights: [],
      counters: { comparisons },
    };
    while (i < A.length && j < B.length) {
      const x = A[i];
      const y = B[j];
      if (!x || !y) break;
      comparisons++;
      const takeA = x.value <= y.value;
      yield {
        line: takeA ? 4 : 5,
        narration: `${x.value} ${takeA ? "≤" : ">"} ${y.value}: take ${takeA ? x.value : y.value}.`,
        state: scene(),
        vars: { a: x.value, b: y.value },
        highlights: [
          hl(x.id, takeA ? "active" : "compare", "a"),
          hl(y.id, takeA ? "compare" : "active", "b"),
        ],
        counters: { comparisons },
      };
      out.push(takeA ? x : y);
      if (takeA) i++;
      else j++;
    }
    const rest = i < A.length ? A.slice(i) : B.slice(j);
    if (rest.length) {
      out.push(...rest);
      i = A.length;
      j = B.length;
      yield {
        line: 8,
        narration: `One list is empty: attach the rest, ${rest.map((c) => c.value).join(", ")}, in one step.`,
        state: scene(),
        vars: {},
        highlights: rest.map((c) => hl(c.id, "change")),
        counters: { comparisons },
      };
    }
    yield {
      line: 9,
      narration: `Merged: ${out.map((c) => c.value).join(" → ")}.`,
      state: scene(),
      vars: {},
      highlights: out.map((c) => hl(c.id, "done")),
      counters: { comparisons },
    };
  },
};
