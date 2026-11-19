import type { Algorithm, StepYield } from "@shivumat/viz-core";
import { list, mark, range, type ArrayState } from "./shared.js";

const code = [
  "function mergeSort(a: number[], lo = 0, hi = a.length - 1) {",
  "  if (lo >= hi) return;",
  "  const mid = Math.floor((lo + hi) / 2);",
  "  mergeSort(a, lo, mid);",
  "  mergeSort(a, mid + 1, hi);",
  "  merge(a, lo, mid, hi);",
  "}",
  "function merge(a: number[], lo: number, mid: number, hi: number) {",
  "  const left = a.slice(lo, mid + 1), right = a.slice(mid + 1, hi + 1);",
  "  let i = 0, j = 0, k = lo;",
  "  while (i < left.length && j < right.length) {",
  "    a[k++] = left[i] <= right[j] ? left[i++] : right[j++];",
  "  }",
  "  while (i < left.length) a[k++] = left[i++];",
  "  while (j < right.length) a[k++] = right[j++];",
  "}",
];

type Yield = StepYield<ArrayState>;

export const mergeSort: Algorithm<number[], ArrayState> = {
  meta: {
    id: "merge-sort",
    topic: "sorting",
    title: "Merge sort",
    complexity: { time: "O(n log n)", space: "O(n)" },
    code: { language: "ts", lines: code },
  },
  *run(input): Generator<Yield, void, undefined> {
    const a = [...input];
    const n = a.length;
    let comparisons = 0;
    let writes = 0;
    const counters = () => ({ comparisons, writes });
    const snapshot = () => ({ array: [...a] });

    function* merge(lo: number, mid: number, hi: number): Generator<Yield, void, undefined> {
      const left = a.slice(lo, mid + 1);
      const right = a.slice(mid + 1, hi + 1);
      const vars = (k: number) => ({ lo, mid, hi, k, left: list(left), right: list(right) });
      yield {
        line: 9,
        narration: `Merge the sorted halves ${list(left)} and ${list(right)}.`,
        state: snapshot(),
        vars: vars(lo),
        highlights: [...mark(range(lo, mid), "compare"), ...mark(range(mid + 1, hi), "compare")],
        counters: counters(),
      };
      let i = 0;
      let j = 0;
      let k = lo;
      while (i < left.length && j < right.length) {
        const x = left[i] ?? 0;
        const y = right[j] ?? 0;
        comparisons++;
        const takeLeft = x <= y;
        const value = takeLeft ? x : y;
        if (takeLeft) i++;
        else j++;
        a[k] = value;
        writes++;
        yield {
          line: 12,
          narration: takeLeft
            ? `${x} is not greater than ${y}, so write ${x} at index ${k}.`
            : `${y} is less than ${x}, so write ${y} at index ${k}.`,
          state: snapshot(),
          vars: vars(k),
          highlights: mark([k], "change", "k"),
          counters: counters(),
        };
        k++;
      }
      for (const [rest, line, from] of [
        [left, 14, i],
        [right, 15, j],
      ] as const) {
        for (let r = from; r < rest.length; r++) {
          const value = rest[r] ?? 0;
          a[k] = value;
          writes++;
          yield {
            line,
            narration: `Copy the remaining ${value} to index ${k}.`,
            state: snapshot(),
            vars: vars(k),
            highlights: mark([k], "change", "k"),
            counters: counters(),
          };
          k++;
        }
      }
    }

    function* sort(lo: number, hi: number): Generator<Yield, void, undefined> {
      if (lo >= hi) return;
      const mid = Math.floor((lo + hi) / 2);
      yield {
        line: 3,
        narration: `Split indices ${lo} to ${hi} at ${mid}.`,
        state: snapshot(),
        vars: { lo, mid, hi },
        highlights: mark(range(lo, hi), "active"),
        counters: counters(),
      };
      yield* sort(lo, mid);
      yield* sort(mid + 1, hi);
      yield* merge(lo, mid, hi);
    }

    yield {
      line: 1,
      narration: `Start with the array ${list(a)}.`,
      state: snapshot(),
      vars: {},
      highlights: [],
      counters: counters(),
    };
    yield* sort(0, n - 1);
    yield {
      line: null,
      narration: `The array is sorted: ${list(a)}.`,
      state: snapshot(),
      vars: {},
      highlights: mark(range(0, n - 1), "done"),
      counters: counters(),
    };
  },
};
