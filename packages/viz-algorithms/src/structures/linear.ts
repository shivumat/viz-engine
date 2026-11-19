import type {
  Algorithm,
  Highlight,
  SceneEdge,
  SceneNode,
  SceneState,
  StepYield,
} from "@shivumat/viz-core";

/** Operations for stack and queue runs: numbers are pushed/enqueued; words pop/dequeue/peek. */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type OpsInput = { ops: string[] };

type Yield = StepYield<SceneState>;
const hl = (id: string, state: Highlight["state"], label?: string): Highlight => ({
  target: `node.${id}`,
  state,
  ...(label ? { label } : {}),
});

const stackCode = [
  "class Stack<T> {",
  "  private items: T[] = [];",
  "  push(x: T) { this.items.push(x); }",
  "  pop() { return this.items.pop(); }",
  "  peek() { return this.items.at(-1); }",
  "}",
];

/** A stack, drawn as a column that grows upward: last in, first out. */
export const stack: Algorithm<OpsInput, SceneState> = {
  meta: {
    id: "stack",
    topic: "stacks-and-queues",
    title: "Stack",
    complexity: { time: "O(1) per operation", space: "O(n)" },
    code: { language: "ts", lines: stackCode },
  },
  *run({ ops }): Generator<Yield, void, undefined> {
    const items: SceneNode[] = [];
    let made = 0;
    let operations = 0;
    const scene = (): SceneState => ({
      nodes: items.map((n, i) => ({ ...n, x: 0, y: -i })),
      edges: [],
      alt: items.length
        ? `Stack, top to bottom: ${[...items]
            .reverse()
            .map((n) => n.label)
            .join(", ")}.`
        : "Empty stack.",
    });
    const top = () =>
      items.length ? [hl(items[items.length - 1]?.id ?? "", "active", "top")] : [];

    yield {
      line: 2,
      narration: "Start with an empty stack.",
      state: scene(),
      vars: { size: 0 },
      highlights: [],
      counters: { operations },
    };
    for (const op of ops) {
      operations++;
      if (/^-?\d+$/.test(op)) {
        const node: SceneNode = { id: `s${made++}`, label: op, x: 0, y: 0 };
        items.push(node);
        yield {
          line: 3,
          narration: `Push ${op} on top.`,
          state: scene(),
          vars: { size: items.length, value: Number(op) },
          highlights: [hl(node.id, "change", "top")],
          counters: { operations },
        };
      } else if (op === "pop") {
        const removed = items[items.length - 1];
        if (!removed) {
          yield {
            line: 4,
            narration: "Pop on an empty stack: nothing to remove.",
            state: scene(),
            vars: { size: 0 },
            highlights: [],
            counters: { operations },
          };
          continue;
        }
        yield {
          line: 4,
          narration: `Pop takes the top value, ${removed.label}.`,
          state: scene(),
          vars: { size: items.length },
          highlights: [hl(removed.id, "fail", "top")],
          counters: { operations },
        };
        items.pop();
        yield {
          line: 4,
          narration: `${removed.label} is gone; the value below is the new top.`,
          state: scene(),
          vars: { size: items.length, popped: Number(removed.label) },
          highlights: top(),
          counters: { operations },
        };
      } else {
        const t = items[items.length - 1];
        yield {
          line: 5,
          narration: t
            ? `Peek reads the top, ${t.label}, without removing it.`
            : "Peek on an empty stack: nothing there.",
          state: scene(),
          vars: { size: items.length, peeked: t ? Number(t.label) : null },
          highlights: t ? [hl(t.id, "compare", "top")] : [],
          counters: { operations },
        };
      }
    }
  },
};

const queueCode = [
  "class Queue<T> {",
  "  private items: T[] = [];",
  "  enqueue(x: T) { this.items.push(x); }",
  "  dequeue() { return this.items.shift(); }",
  "  peek() { return this.items[0]; }",
  "}",
];

/** A queue, drawn as a row with the front on the left: first in, first out. */
export const queue: Algorithm<OpsInput, SceneState> = {
  meta: {
    id: "queue",
    topic: "stacks-and-queues",
    title: "Queue",
    complexity: { time: "O(1) per operation (amortised)", space: "O(n)" },
    code: { language: "ts", lines: queueCode },
  },
  *run({ ops }): Generator<Yield, void, undefined> {
    const items: SceneNode[] = [];
    let made = 0;
    let operations = 0;
    const scene = (): SceneState => ({
      nodes: items.map((n, i) => ({ ...n, x: i, y: 0 })),
      edges: items
        .slice(1)
        .map((n, i): SceneEdge => ({ id: `link.${n.id}`, from: items[i]?.id ?? "", to: n.id })),
      alt: items.length
        ? `Queue, front to back: ${items.map((n) => n.label).join(", ")}.`
        : "Empty queue.",
    });
    const ends = (): Highlight[] => {
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return [];
      return first === last
        ? [hl(first.id, "active", "front")]
        : [hl(first.id, "active", "front"), hl(last.id, "active", "rear")];
    };

    yield {
      line: 2,
      narration: "Start with an empty queue.",
      state: scene(),
      vars: { size: 0 },
      highlights: [],
      counters: { operations },
    };
    for (const op of ops) {
      operations++;
      if (/^-?\d+$/.test(op)) {
        const node: SceneNode = { id: `q${made++}`, label: op, x: 0, y: 0 };
        items.push(node);
        yield {
          line: 3,
          narration: `Enqueue ${op} at the rear.`,
          state: scene(),
          vars: { size: items.length, value: Number(op) },
          highlights: [
            ...ends().filter((h) => h.target !== `node.${node.id}`),
            hl(node.id, "change", "rear"),
          ],
          counters: { operations },
        };
      } else if (op === "dequeue") {
        const removed = items[0];
        if (!removed) {
          yield {
            line: 4,
            narration: "Dequeue on an empty queue: nothing to remove.",
            state: scene(),
            vars: { size: 0 },
            highlights: [],
            counters: { operations },
          };
          continue;
        }
        yield {
          line: 4,
          narration: `Dequeue takes the front value, ${removed.label}.`,
          state: scene(),
          vars: { size: items.length },
          highlights: [hl(removed.id, "fail", "front")],
          counters: { operations },
        };
        items.shift();
        yield {
          line: 4,
          narration: `${removed.label} leaves; everyone moves up one place.`,
          state: scene(),
          vars: { size: items.length, dequeued: Number(removed.label) },
          highlights: ends(),
          counters: { operations },
        };
      } else {
        const f = items[0];
        yield {
          line: 5,
          narration: f
            ? `Peek reads the front, ${f.label}, without removing it.`
            : "Peek on an empty queue: nothing there.",
          state: scene(),
          vars: { size: items.length, peeked: f ? Number(f.label) : null },
          highlights: f ? [hl(f.id, "compare", "front")] : [],
          counters: { operations },
        };
      }
    }
  },
};
