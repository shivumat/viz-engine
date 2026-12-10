import type { Algorithm, SceneEdge, SceneNode, SceneState, StepYield } from "@shivumat/viz-core";
import { caption, heapSlot, hl } from "./common.js";
import type { OpsInput } from "./linear.js";

type Yield = StepYield<SceneState>;

const code = [
  "class MinHeap {",
  "  a: number[] = [];",
  "  push(x: number) { this.a.push(x); this.up(this.a.length - 1); }",
  "  pop() { const top = this.a[0]; this.a[0] = this.a.pop()!; this.down(0); return top; }",
  "  up(i: number) { while (i > 0 && this.a[p(i)] > this.a[i]) { swap(i, p(i)); i = p(i); } }",
  "  down(i: number) { /* swap with the smaller child while it is smaller */ }",
  "}",
  "// parent p(i) = (i - 1) >> 1; children 2i + 1 and 2i + 2",
];

/**
 * A min-heap shown twice: as the tree it means and as the array it is stored in. Every
 * value keeps its identity, so a swap moves the same value in both views at once, and one
 * highlight lights it up in both.
 */
export const minHeap: Algorithm<OpsInput, SceneState> = {
  meta: {
    id: "min-heap",
    topic: "heaps",
    title: "Min-heap: push and pop",
    complexity: { time: "O(log n) per push or pop", space: "O(n)" },
    code: { language: "ts", lines: code },
  },
  *run({ ops }): Generator<Yield, void, undefined> {
    const heap: { id: string; value: number }[] = [];
    let made = 0;
    let comparisons = 0;
    let swaps = 0;
    const levels = () => Math.max(1, Math.ceil(Math.log2(heap.length + 1)));
    const scene = (): SceneState => {
      const L = levels();
      const arrayY = L * 1.2 + 0.8;
      const nodes: SceneNode[] = [
        caption("tree", "tree", -1.2, 0),
        caption("array", "array", -1.2, arrayY),
      ];
      const edges: SceneEdge[] = [];
      // The whole tree, then the whole array: the order keyboard focus walks them in.
      heap.forEach((item, i) => {
        const { x, y } = heapSlot(i, L);
        nodes.push({ id: item.id, label: String(item.value), x, y, shape: "circle" });
        if (i > 0)
          edges.push({ id: `edge.${item.id}`, from: heap[(i - 1) >> 1]?.id ?? "", to: item.id });
      });
      heap.forEach((item, i) => {
        nodes.push({ id: `arr-${item.id}`, label: String(item.value), x: i, y: arrayY });
      });
      return {
        nodes,
        edges,
        alt: heap.length
          ? `Min-heap as an array: ${heap.map((h) => h.value).join(", ")}.`
          : "Empty heap.",
      };
    };
    const both = (id: string, state: Parameters<typeof hl>[1], label?: string) => [
      hl(id, state, label),
      hl(`arr-${id}`, state),
    ];
    const c = () => ({ comparisons, swaps });
    /** The heap rule on one edge: parent at index p, child at index i (D47). */
    const check = (
      parent: { id: string; value: number },
      child: { id: string; value: number },
      p: number,
      i: number,
    ) => ({
      verb: "check",
      targets: [
        `node.${parent.id}`,
        `node.${child.id}`,
        `node.arr-${parent.id}`,
        `node.arr-${child.id}`,
      ],
      detail: { parent: parent.value, child: child.value, p, i, ok: parent.value <= child.value },
    });

    yield {
      line: 2,
      narration: "Start with an empty min-heap: every parent is at most its children.",
      state: scene(),
      vars: { size: 0 },
      highlights: [],
      counters: c(),
    };
    for (const op of ops) {
      if (/^-?\d+$/.test(op)) {
        const item = { id: `h${made++}`, value: Number(op) };
        heap.push(item);
        let i = heap.length - 1;
        yield {
          line: 3,
          narration: `Push ${op}: it goes in the next free slot, index ${i}.`,
          state: scene(),
          vars: { size: heap.length, i },
          highlights: both(item.id, "change", "new"),
          counters: c(),
        };
        while (i > 0) {
          const p = (i - 1) >> 1;
          const parent = heap[p];
          const child = heap[i];
          if (!parent || !child) break;
          comparisons++;
          const up = {
            question: `${child.value} sits under ${parent.value}. Does it swap up?`,
            choices: ["Swap up", "Stay"],
            answer: parent.value > child.value ? 0 : 1,
            explanation:
              parent.value > child.value
                ? `${parent.value} > ${child.value} breaks the rule "a parent is at most its children".`
                : `${parent.value} ≤ ${child.value}: the rule holds, so sifting stops.`,
          };
          if (parent.value <= child.value) {
            yield {
              predict: up,
              line: 5,
              narration: `${parent.value} ≤ ${child.value}: the parent is not bigger, so ${child.value} stays.`,
              state: scene(),
              vars: { size: heap.length, i, parent: p },
              highlights: [...both(parent.id, "compare"), ...both(child.id, "active")],
              counters: c(),
              action: check(parent, child, p, i),
            };
            break;
          }
          yield {
            predict: up,
            line: 5,
            narration: `${parent.value} > ${child.value}: swap ${child.value} up.`,
            state: scene(),
            vars: { size: heap.length, i, parent: p },
            highlights: [...both(parent.id, "compare"), ...both(child.id, "active")],
            counters: c(),
            action: check(parent, child, p, i),
          };
          heap[p] = child;
          heap[i] = parent;
          swaps++;
          i = p;
          yield {
            line: 5,
            narration: `${child.value} moved up to index ${i}.`,
            state: scene(),
            vars: { size: heap.length, i },
            highlights: both(child.id, "change"),
            counters: c(),
          };
        }
      } else if (op === "pop") {
        const top = heap[0];
        if (!top) {
          yield {
            line: 4,
            narration: "Pop on an empty heap: nothing to remove.",
            state: scene(),
            vars: { size: 0 },
            highlights: [],
            counters: c(),
          };
          continue;
        }
        yield {
          line: 4,
          narration: `Pop returns the minimum, ${top.value}, at the root.`,
          state: scene(),
          vars: { size: heap.length },
          highlights: both(top.id, "fail", "min"),
          counters: c(),
        };
        const last = heap.pop();
        if (last && last !== top) {
          heap[0] = last;
          yield {
            line: 4,
            narration: `Move the last value, ${last.value}, to the root.`,
            state: scene(),
            vars: { size: heap.length },
            highlights: both(last.id, "change"),
            counters: c(),
          };
          let i = 0;
          for (;;) {
            const l = 2 * i + 1;
            const r = l + 1;
            let small = i;
            if (l < heap.length) {
              comparisons++;
              if ((heap[l]?.value ?? 0) < (heap[small]?.value ?? 0)) small = l;
            }
            if (r < heap.length) {
              comparisons++;
              if ((heap[r]?.value ?? 0) < (heap[small]?.value ?? 0)) small = r;
            }
            const cur = heap[i];
            const kid = heap[small];
            const down = (swap: boolean) => ({
              question: `Sifting ${cur?.value ?? ""} down. Swap it with a child, or stop?`,
              choices: ["Swap with the smaller child", "Stop"],
              answer: swap ? 0 : 1,
              explanation: swap
                ? `Its smaller child, ${kid?.value ?? ""}, is smaller than ${cur?.value ?? ""}, so they swap.`
                : `No child is smaller than ${cur?.value ?? ""}: the heap rule holds again.`,
            });
            if (small === i || !cur || !kid) {
              if (cur)
                yield {
                  predict: down(false),
                  line: 6,
                  narration: `${cur.value} is no bigger than its children: the heap is fixed.`,
                  state: scene(),
                  vars: { size: heap.length, i },
                  highlights: both(cur.id, "done"),
                  counters: c(),
                };
              break;
            }
            yield {
              predict: down(true),
              line: 6,
              narration: `${kid.value} is the smaller child and smaller than ${cur.value}: swap them.`,
              state: scene(),
              vars: { size: heap.length, i, child: small },
              highlights: [...both(cur.id, "active"), ...both(kid.id, "compare")],
              counters: c(),
              action: check(cur, kid, i, small),
            };
            heap[i] = kid;
            heap[small] = cur;
            swaps++;
            i = small;
          }
        } else {
          yield {
            line: 4,
            narration: "The heap is now empty.",
            state: scene(),
            vars: { size: 0 },
            highlights: [],
            counters: c(),
          };
        }
      } else {
        const top = heap[0];
        yield {
          line: 4,
          narration: top
            ? `Peek: the minimum is ${top.value}, at the root.`
            : "Peek on an empty heap.",
          state: scene(),
          vars: { size: heap.length },
          highlights: top ? both(top.id, "compare", "min") : [],
          counters: c(),
        };
      }
    }
  },
};

/**
 * The heap's twins for the scene view: each tree node with its array cell, named by the
 * index they share, so hovering or focusing either one lights up both.
 */
export function heapTwins(scene: SceneState): Map<string, { twin: string; name: string }> {
  const twins = new Map<string, { twin: string; name: string }>();
  for (const cell of scene.nodes) {
    if (!cell.id.startsWith("arr-")) continue;
    const treeId = cell.id.slice("arr-".length);
    if (!scene.nodes.some((n) => n.id === treeId)) continue;
    twins.set(cell.id, { twin: treeId, name: `${cell.label} at array index ${cell.x}` });
    twins.set(treeId, { twin: cell.id, name: `${cell.label} in the tree, array index ${cell.x}` });
  }
  return twins;
}
