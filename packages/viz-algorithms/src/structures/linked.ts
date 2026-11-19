import type {
  Algorithm,
  Highlight,
  SceneEdge,
  SceneNode,
  SceneState,
  StepYield,
} from "@shivumat/viz-core";

type Yield = StepYield<SceneState>;
const hl = (id: string, state: Highlight["state"], label?: string): Highlight => ({
  target: `node.${id}`,
  state,
  ...(label ? { label } : {}),
});

const code = [
  "function reverse(head: ListNode | null) {",
  "  let prev = null, curr = head;",
  "  while (curr) {",
  "    const next = curr.next;",
  "    curr.next = prev;",
  "    prev = curr;",
  "    curr = next;",
  "  }",
  "  return prev;",
  "}",
];

const NULL_LEFT = "nullL";
const NULL_RIGHT = "nullR";

/**
 * Reverse a singly linked list in place. Nodes stay put; each `next` arrow swings from the
 * node on its right to the node on its left, one at a time, as prev and curr walk along.
 */
export const reverseList: Algorithm<number[], SceneState> = {
  meta: {
    id: "reverse-linked-list",
    topic: "linked-lists",
    title: "Reverse a linked list",
    complexity: { time: "O(n)", space: "O(1)" },
    code: { language: "ts", lines: code },
  },
  *run(values): Generator<Yield, void, undefined> {
    const ids = values.map((_, i) => `n${i}`);
    const nodes: SceneNode[] = [
      { id: NULL_LEFT, label: "null", x: -1, y: 0, shape: "circle" },
      ...values.map((v, i): SceneNode => ({ id: ids[i] ?? "", label: String(v), x: i, y: 0 })),
      { id: NULL_RIGHT, label: "null", x: values.length, y: 0, shape: "circle" },
    ];
    // next pointer of each node, by id.
    const next = new Map<string, string>(ids.map((id, i) => [id, ids[i + 1] ?? NULL_RIGHT]));
    let pointerUpdates = 0;
    const scene = (): SceneState => ({
      nodes,
      edges: ids.map((id): SceneEdge => ({
        id: `next.${id}`,
        from: id,
        to: next.get(id) ?? NULL_RIGHT,
      })),
      alt: `Nodes ${values.join(", ")}; ${ids.map((id, i) => `${values[i]} points to ${labelOf(next.get(id))}`).join("; ")}.`,
    });
    const labelOf = (id: string | undefined) => {
      if (!id || id === NULL_LEFT || id === NULL_RIGHT) return "null";
      return String(values[ids.indexOf(id)]);
    };
    const pointers = (prev: string, curr: string, nxt?: string): Highlight[] => [
      hl(prev, "done", "prev"),
      hl(curr, "active", "curr"),
      ...(nxt ? [hl(nxt, "compare", "next")] : []),
    ];

    let prev = NULL_LEFT;
    let curr = ids[0] ?? NULL_RIGHT;
    yield {
      line: 2,
      narration: `Reverse the list ${values.join(" → ")}. prev starts at null and curr at the head.`,
      state: scene(),
      vars: { prev: "null", curr: labelOf(curr), next: null },
      highlights: pointers(prev, curr),
      counters: { "pointer updates": pointerUpdates },
    };

    while (curr !== NULL_RIGHT) {
      const nxt = next.get(curr) ?? NULL_RIGHT;
      yield {
        line: 4,
        narration: `Remember next = ${labelOf(nxt)} before breaking the link.`,
        state: scene(),
        vars: { prev: labelOf(prev), curr: labelOf(curr), next: labelOf(nxt) },
        highlights: pointers(prev, curr, nxt),
        counters: { "pointer updates": pointerUpdates },
      };
      next.set(curr, prev);
      pointerUpdates++;
      yield {
        line: 5,
        narration: `Point ${labelOf(curr)}.next back at ${labelOf(prev)}.`,
        state: scene(),
        vars: { prev: labelOf(prev), curr: labelOf(curr), next: labelOf(nxt) },
        highlights: [
          ...pointers(prev, curr, nxt).filter((h) => h.label !== "curr"),
          hl(curr, "change", "curr"),
        ],
        counters: { "pointer updates": pointerUpdates },
      };
      prev = curr;
      curr = nxt;
      yield {
        line: 7,
        narration: `Step forward: prev = ${labelOf(prev)}, curr = ${labelOf(curr)}.`,
        state: scene(),
        vars: { prev: labelOf(prev), curr: labelOf(curr), next: labelOf(nxt) },
        highlights: pointers(prev, curr),
        counters: { "pointer updates": pointerUpdates },
      };
    }

    yield {
      line: 9,
      narration: `curr is null, so the list is reversed: ${[...values].reverse().join(" → ")}. prev is the new head.`,
      state: scene(),
      vars: { prev: labelOf(prev), curr: "null", next: null },
      highlights: [...ids.map((id) => hl(id, "done")), hl(prev, "done", "head")],
      counters: { "pointer updates": pointerUpdates },
    };
  },
};
