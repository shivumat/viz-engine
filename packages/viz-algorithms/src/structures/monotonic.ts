import type { Algorithm, Highlight, SceneNode, SceneState, StepYield } from "@shivumat/viz-core";

type Yield = StepYield<SceneState>;
const hl = (id: string, state: Highlight["state"], label?: string): Highlight => ({
  target: `node.${id}`,
  state,
  ...(label ? { label } : {}),
});

const code = [
  "function nextGreater(a: number[]) {",
  "  const ans = a.map(() => -1), stack: number[] = [];",
  "  for (let i = 0; i < a.length; i++) {",
  "    while (stack.length && a[stack.at(-1)!] < a[i]) {",
  "      ans[stack.pop()!] = a[i];",
  "    }",
  "    stack.push(i);",
  "  }",
  "  return ans;",
  "}",
];

/**
 * Next greater element with a monotonic stack. Three rows: the input, the answers filling in
 * below it, and the stack of indices still waiting for something bigger, on the right.
 */
export const nextGreater: Algorithm<number[], SceneState> = {
  meta: {
    id: "next-greater-element",
    topic: "stacks-and-queues",
    title: "Next greater element (monotonic stack)",
    complexity: { time: "O(n): each index is pushed and popped once", space: "O(n)" },
    code: { language: "ts", lines: code },
  },
  *run(a): Generator<Yield, void, undefined> {
    const n = a.length;
    const ans: (number | null)[] = a.map(() => null);
    const stack: number[] = [];
    let pushes = 0;
    let pops = 0;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [
        { id: "cap-in", label: "values", x: -1.2, y: 0, shape: "label" },
        { id: "cap-ans", label: "next greater", x: -1.2, y: 1.4, shape: "label" },
        { id: "cap-stack", label: "stack ↑", x: n + 1, y: 2.3, shape: "label" },
        ...a.map((v, i): SceneNode => ({ id: `a${i}`, label: String(v), x: i, y: 0 })),
        ...a.map((_, i): SceneNode => ({
          id: `r${i}`,
          label: ans[i] === null ? "?" : String(ans[i]),
          x: i,
          y: 1.4,
        })),
        ...stack.map((idx, k): SceneNode => ({
          id: `s${idx}`,
          label: String(a[idx]),
          x: n + 1,
          y: 1.4 - k * 0.8,
        })),
      ];
      return {
        nodes,
        edges: [],
        alt: `Input ${a.join(", ")}. Answers so far: ${ans.map((v) => (v === null ? "?" : v)).join(", ")}. Stack, top first: ${
          stack.length
            ? [...stack]
                .reverse()
                .map((i) => a[i])
                .join(", ")
            : "empty"
        }.`,
      };
    };
    const c = () => ({ pushes, pops });

    yield {
      line: 2,
      narration: `For each value in ${a.join(", ")}, find the first bigger value to its right.`,
      state: scene(),
      vars: { i: null },
      highlights: [],
      counters: c(),
    };
    for (let i = 0; i < n; i++) {
      const v = a[i] ?? 0;
      yield {
        line: 3,
        narration: `Look at ${v}.`,
        state: scene(),
        vars: { i, value: v },
        highlights: [hl(`a${i}`, "active", "i")],
        counters: c(),
      };
      while (stack.length && (a[stack[stack.length - 1] ?? 0] ?? 0) < v) {
        const top = stack[stack.length - 1] ?? 0;
        yield {
          line: 4,
          narration: `${a[top]} on the stack is smaller than ${v}: ${v} is its next greater element.`,
          state: scene(),
          vars: { i, value: v, top: a[top] ?? null },
          highlights: [hl(`a${i}`, "active", "i"), hl(`s${top}`, "compare", "top")],
          counters: c(),
        };
        stack.pop();
        pops++;
        ans[top] = v;
        yield {
          line: 5,
          narration: `Pop it and record ${v} as the answer for index ${top}.`,
          state: scene(),
          vars: { i, value: v },
          highlights: [hl(`a${i}`, "active", "i"), hl(`r${top}`, "change")],
          counters: c(),
        };
      }
      stack.push(i);
      pushes++;
      yield {
        line: 7,
        narration: `Push ${v}: it waits on the stack for something bigger. The stack stays decreasing from bottom to top.`,
        state: scene(),
        vars: { i, value: v },
        highlights: [hl(`s${i}`, "change", "top")],
        counters: c(),
      };
    }
    for (const idx of stack) ans[idx] = -1;
    stack.length = 0;
    yield {
      line: 9,
      narration: `Values left on the stack have no bigger value to their right: their answer is -1. Answers: ${ans.join(", ")}.`,
      state: scene(),
      vars: { i: null },
      highlights: a.map((_, i) => hl(`r${i}`, "done")),
      counters: c(),
    };
  },
};
