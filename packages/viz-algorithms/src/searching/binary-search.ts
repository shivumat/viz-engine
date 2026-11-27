import type { Algorithm, Highlight, StepYield } from "@shivumat/viz-core";
import { list, mark, type ArrayState } from "../sorting/shared.js";

const code = [
  "function binarySearch(a: number[], target: number) {",
  "  let lo = 0, hi = a.length - 1;",
  "  while (lo <= hi) {",
  "    const mid = Math.floor((lo + hi) / 2);",
  "    if (a[mid] === target) return mid;",
  "    if (a[mid] < target) lo = mid + 1;",
  "    else hi = mid - 1;",
  "  }",
  "  return -1;",
  "}",
];

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type SearchInput = { array: number[]; target: number };

/** Binary search on a sorted array: the window [lo, hi] halves each step; ruled-out values dim. */
export const binarySearch: Algorithm<SearchInput, ArrayState> = {
  meta: {
    id: "binary-search",
    topic: "searching",
    title: "Binary search",
    complexity: { time: "O(log n)", space: "O(1)" },
    code: { language: "ts", lines: code },
  },
  *run({ array, target }): Generator<StepYield<ArrayState>, void, undefined> {
    const a = [...array];
    let comparisons = 0;
    let lo = 0;
    let hi = a.length - 1;
    const state = (): ArrayState => ({ array: [...a], window: [lo, Math.max(lo, hi)] });
    const ends = (): Highlight[] =>
      lo <= hi ? [...mark([lo], "active", "lo"), ...mark([hi], "active", "hi")] : [];

    yield {
      line: 2,
      narration: `Search ${list(a)} for ${target}. lo starts at index 0 and hi at index ${hi}.`,
      state: state(),
      vars: { target, lo, hi, mid: null },
      highlights: ends(),
      counters: { comparisons },
    };

    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const value = a[mid] ?? 0;
      // Floor vs ceiling is the usual slip, so the ceiling is always a choice when it differs.
      const choices = [...new Set([lo, mid, Math.ceil((lo + hi) / 2), hi])].sort((x, y) => x - y);
      yield {
        line: 4,
        narration: `mid is index ${mid}, holding ${value}.`,
        predict:
          choices.length < 2
            ? undefined
            : {
                question: `lo is ${lo} and hi is ${hi}. Which index is mid?`,
                choices: choices.map((c) => `Index ${c}`),
                answer: choices.indexOf(mid),
                explanation: `mid = ⌊(${lo} + ${hi}) / 2⌋ = ${mid}. Integer division rounds down.`,
              },
        state: state(),
        vars: { target, lo, hi, mid },
        highlights: [...ends(), ...mark([mid], "compare", "mid")],
        counters: { comparisons },
      };
      comparisons++;
      if (value === target) {
        yield {
          line: 5,
          narration: `a[${mid}] is ${target}, the target: found at index ${mid} after ${comparisons} comparison${comparisons === 1 ? "" : "s"}.`,
          state: { array: [...a], window: [mid, mid] },
          vars: { target, lo, hi, mid },
          highlights: mark([mid], "done"),
          counters: { comparisons },
        };
        return;
      }
      comparisons++;
      if (value < target) {
        lo = mid + 1;
        yield {
          line: 6,
          narration: `${value} is less than ${target}, so the target can only be to the right. Move lo to ${lo}.`,
          state: state(),
          vars: { target, lo, hi, mid },
          highlights: ends(),
          counters: { comparisons },
        };
      } else {
        hi = mid - 1;
        yield {
          line: 7,
          narration: `${value} is greater than ${target}, so the target can only be to the left. Move hi to ${hi}.`,
          state: state(),
          vars: { target, lo, hi, mid },
          highlights: ends(),
          counters: { comparisons },
        };
      }
    }

    yield {
      line: 9,
      narration: `lo passed hi, so ${target} is not in the array.`,
      state: { array: [...a], window: [0, -1] },
      vars: { target, lo, hi, mid: null },
      highlights: [],
      counters: { comparisons },
    };
  },
};
