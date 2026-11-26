import type { Algorithm, StepYield } from "@shivumat/viz-core";
import { list, mark, range, type ArrayState } from "./shared.js";
import { act, compared } from "./actions.js";

const code = [
  "function bubbleSort(a: number[]) {",
  "  for (let i = 0; i < a.length - 1; i++) {",
  "    for (let j = 0; j < a.length - 1 - i; j++) {",
  "      if (a[j] > a[j + 1]) {",
  "        [a[j], a[j + 1]] = [a[j + 1], a[j]];",
  "      }",
  "    }",
  "  }",
  "  return a;",
  "}",
];

export const bubbleSort: Algorithm<number[], ArrayState> = {
  meta: {
    id: "bubble-sort",
    topic: "sorting",
    title: "Bubble sort",
    complexity: { time: "O(n²)", space: "O(1)" },
    code: { language: "ts", lines: code },
  },
  *run(input): Generator<StepYield<ArrayState>, void, undefined> {
    const a = [...input];
    const n = a.length;
    let comparisons = 0;
    let swaps = 0;
    const counters = () => ({ comparisons, swaps });
    /** Indices already in their final place after `passes` completed passes. */
    const settled = (passes: number) => range(n - passes, n - 1);

    yield {
      line: 1,
      narration: `Start with the array ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: [],
      counters: counters(),
      action: act("start", []),
    };

    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < n - 1 - i; j++) {
        const x = a[j] ?? 0;
        const y = a[j + 1] ?? 0;
        comparisons++;
        yield {
          line: 4,
          narration: `${j === 0 ? `Pass ${i + 1}: compare` : "Compare"} ${x} and ${y}.`,
          state: { array: [...a] },
          vars: { i, j },
          highlights: [
            ...mark([j], "compare", "j"),
            ...mark([j + 1], "compare"),
            ...mark(settled(i), "done"),
          ],
          counters: counters(),
          action: compared([j, j + 1], x, y),
        };
        if (x > y) {
          a[j] = y;
          a[j + 1] = x;
          swaps++;
          yield {
            line: 5,
            narration: `${x} is greater than ${y}, so swap them.`,
            state: { array: [...a] },
            vars: { i, j },
            highlights: [...mark([j, j + 1], "change"), ...mark(settled(i), "done")],
            counters: counters(),
            action: act("swap", [j, j + 1]),
          };
        }
      }
      yield {
        line: 2,
        narration: `Pass ${i + 1} ends. ${a[n - 1 - i]} is in its final place.`,
        state: { array: [...a] },
        vars: { i },
        highlights: mark(settled(i + 1), "done"),
        counters: counters(),
        action: act("settle", [n - 1 - i]),
      };
    }

    yield {
      line: 9,
      narration: `The array is sorted: ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: mark(range(0, n - 1), "done"),
      counters: counters(),
      action: act("finish", []),
    };
  },
};
