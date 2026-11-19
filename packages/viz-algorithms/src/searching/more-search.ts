import type { Algorithm, Highlight, StepYield } from "@shivumat/viz-core";
import { list, mark, type ArrayState } from "../sorting/shared.js";
import type { SearchInput } from "./binary-search.js";

type Yield = StepYield<ArrayState>;

const rotatedCode = [
  "function searchRotated(a: number[], target: number) {",
  "  let lo = 0, hi = a.length - 1;",
  "  while (lo <= hi) {",
  "    const mid = (lo + hi) >> 1;",
  "    if (a[mid] === target) return mid;",
  "    if (a[lo] <= a[mid]) {",
  "      if (a[lo] <= target && target < a[mid]) hi = mid - 1; else lo = mid + 1;",
  "    } else {",
  "      if (a[mid] < target && target <= a[hi]) lo = mid + 1; else hi = mid - 1;",
  "    }",
  "  }",
  "  return -1;",
  "}",
];

/** Binary search in a rotated sorted array: one half is always sorted; check if the target is in it. */
export const rotatedSearch: Algorithm<SearchInput, ArrayState> = {
  meta: {
    id: "rotated-binary-search",
    topic: "searching",
    title: "Search a rotated sorted array",
    complexity: { time: "O(log n)", space: "O(1)" },
    code: { language: "ts", lines: rotatedCode },
  },
  *run({ array, target }): Generator<Yield, void, undefined> {
    const a = [...array];
    let lo = 0;
    let hi = a.length - 1;
    let comparisons = 0;
    const ends = (): Highlight[] =>
      lo <= hi ? [...mark([lo], "active", "lo"), ...mark([hi], "active", "hi")] : [];
    yield {
      line: 2,
      narration: `${list(a)} is sorted, then rotated. Search it for ${target}.`,
      state: { array: [...a], window: [lo, Math.max(lo, hi)] },
      vars: { target, lo, hi, mid: null },
      highlights: ends(),
      counters: { comparisons },
    };
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      comparisons++;
      if (a[mid] === target) {
        yield {
          line: 5,
          narration: `a[${mid}] is ${target}: found at index ${mid}.`,
          state: { array: [...a], window: [mid, mid] },
          vars: { target, lo, hi, mid },
          highlights: mark([mid], "done"),
          counters: { comparisons },
        };
        return;
      }
      const leftSorted = (a[lo] ?? 0) <= (a[mid] ?? 0);
      let goLeft: boolean;
      let why: string;
      if (leftSorted) {
        goLeft = (a[lo] ?? 0) <= target && target < (a[mid] ?? 0);
        why = `The left half ${a[lo]}…${a[mid]} is sorted, and ${target} is ${goLeft ? "" : "not "}inside it`;
      } else {
        goLeft = !((a[mid] ?? 0) < target && target <= (a[hi] ?? 0));
        why = `The right half ${a[mid]}…${a[hi]} is sorted, and ${target} is ${goLeft ? "not " : ""}inside it`;
      }
      comparisons += 2;
      yield {
        line: leftSorted ? 7 : 9,
        narration: `${why}, so keep the ${goLeft ? "left" : "right"} half.`,
        state: { array: [...a], window: [lo, hi] },
        vars: { target, lo, hi, mid },
        highlights: [...ends(), ...mark([mid], "compare", "mid")],
        counters: { comparisons },
      };
      if (goLeft) hi = mid - 1;
      else lo = mid + 1;
    }
    yield {
      line: 12,
      narration: `lo passed hi, so ${target} is not in the array.`,
      state: { array: [...a], window: [0, -1] },
      vars: { target, lo, hi, mid: null },
      highlights: [],
      counters: { comparisons },
    };
  },
};

const sqrtCode = [
  "function isqrt(x: number) {",
  "  let lo = 0, hi = x, ans = 0;",
  "  while (lo <= hi) {",
  "    const mid = (lo + hi) >> 1;",
  "    if (mid * mid <= x) { ans = mid; lo = mid + 1; }",
  "    else hi = mid - 1;",
  "  }",
  "  return ans;",
  "}",
];

/**
 * Binary search on the answer: the candidates 0..x are not stored anywhere, but "mid² ≤ x"
 * is true then false along them, so we can halve the range of answers. Bars are mid².
 */
export const integerSqrt: Algorithm<number, ArrayState> = {
  meta: {
    id: "integer-square-root",
    topic: "searching",
    title: "Integer square root (search the answer)",
    complexity: { time: "O(log x)", space: "O(1)" },
    code: { language: "ts", lines: sqrtCode },
  },
  *run(x): Generator<Yield, void, undefined> {
    const top = Math.max(0, Math.floor(x));
    // Draw the candidate answers 0..top as bars of height k² (only the first 41 fit).
    const shown = Math.min(top, 40);
    const squares = Array.from({ length: shown + 1 }, (_, k) => k * k);
    let lo = 0;
    let hi = top;
    let ans = 0;
    let comparisons = 0;
    const view = (): ArrayState => ({
      array: squares,
      window: [Math.min(lo, shown), Math.min(Math.max(lo, hi), shown)],
    });
    yield {
      line: 2,
      narration: `Find the largest k with k² ≤ ${top}. Every candidate k from 0 to ${top} is a bar of height k².`,
      state: view(),
      vars: { x: top, lo, hi, ans },
      highlights: [...mark([0], "active", "lo"), ...mark([Math.min(hi, shown)], "active", "hi")],
      counters: { comparisons },
    };
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      comparisons++;
      const fits = mid * mid <= top;
      yield {
        line: fits ? 5 : 6,
        narration: `${mid}² = ${mid * mid} ${fits ? "≤" : ">"} ${top}: ${fits ? `${mid} works, try bigger` : `${mid} is too big, try smaller`}.`,
        state: view(),
        vars: { x: top, lo, hi, mid, ans: fits ? mid : ans },
        highlights: mid <= shown ? mark([mid], fits ? "change" : "fail", "mid") : [],
        counters: { comparisons },
      };
      if (fits) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    yield {
      line: 8,
      narration: `The integer square root of ${top} is ${ans} (${ans}² = ${ans * ans}).`,
      state: { array: squares, window: [Math.min(ans, shown), Math.min(ans, shown)] },
      vars: { x: top, ans },
      highlights: ans <= shown ? mark([ans], "done", "ans") : [],
      counters: { comparisons },
    };
  },
};
