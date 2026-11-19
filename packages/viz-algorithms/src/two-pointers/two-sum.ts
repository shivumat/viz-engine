import type { Algorithm, Highlight, StepYield } from "@shivumat/viz-core";
import { list, mark, type ArrayState } from "../sorting/shared.js";

const code = [
  "function twoSum(a: number[], target: number) {",
  "  let l = 0, r = a.length - 1;",
  "  while (l < r) {",
  "    const sum = a[l] + a[r];",
  "    if (sum === target) return [l, r];",
  "    if (sum < target) l++;",
  "    else r--;",
  "  }",
  "  return null;",
  "}",
];

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type TwoSumInput = { array: number[]; target: number };

/** Two pointers on a sorted array: move whichever end can only bring the sum closer. */
export const twoSum: Algorithm<TwoSumInput, ArrayState> = {
  meta: {
    id: "two-sum-sorted",
    topic: "two-pointers",
    title: "Two sum (sorted)",
    complexity: { time: "O(n)", space: "O(1)" },
    code: { language: "ts", lines: code },
  },
  *run({ array, target }): Generator<StepYield<ArrayState>, void, undefined> {
    const a = [...array];
    let comparisons = 0;
    let l = 0;
    let r = a.length - 1;
    const state = (): ArrayState => ({ array: [...a], window: [l, Math.max(l, r)] });
    const ends = (): Highlight[] =>
      a.length > 0 ? [...mark([l], "active", "l"), ...mark([r], "active", "r")] : [];

    yield {
      line: 2,
      narration: `Find two values in ${list(a)} that add up to ${target}. Start l at the left end and r at the right.`,
      state: state(),
      vars: { target, l, r, sum: null },
      highlights: ends(),
      counters: { comparisons },
    };

    while (l < r) {
      const sum = (a[l] ?? 0) + (a[r] ?? 0);
      yield {
        line: 4,
        narration: `${a[l]} + ${a[r]} = ${sum}.`,
        state: state(),
        vars: { target, l, r, sum },
        highlights: [...mark([l], "compare", "l"), ...mark([r], "compare", "r")],
        counters: { comparisons },
      };
      comparisons++;
      if (sum === target) {
        yield {
          line: 5,
          narration: `${sum} is the target: indices ${l} and ${r}.`,
          state: state(),
          vars: { target, l, r, sum },
          highlights: [...mark([l], "done", "l"), ...mark([r], "done", "r")],
          counters: { comparisons },
        };
        return;
      }
      comparisons++;
      if (sum < target) {
        l++;
        yield {
          line: 6,
          narration: `${sum} is too small. Only a bigger left value can help, so move l right.`,
          state: state(),
          vars: { target, l, r, sum },
          highlights: ends(),
          counters: { comparisons },
        };
      } else {
        r--;
        yield {
          line: 7,
          narration: `${sum} is too big. Only a smaller right value can help, so move r left.`,
          state: state(),
          vars: { target, l, r, sum },
          highlights: ends(),
          counters: { comparisons },
        };
      }
    }

    yield {
      line: 9,
      narration: `l met r, so no two values add up to ${target}.`,
      state: { array: [...a], window: [0, -1] },
      vars: { target, l, r, sum: null },
      highlights: [],
      counters: { comparisons },
    };
  },
};
