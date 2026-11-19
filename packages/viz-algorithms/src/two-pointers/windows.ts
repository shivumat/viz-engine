import type { Algorithm, StepYield } from "@shivumat/viz-core";
import { list, mark, range, type ArrayState } from "../sorting/shared.js";

type Yield = StepYield<ArrayState>;

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type WindowInput = { array: number[]; k: number };

const windowCode = [
  "function maxWindowSum(a: number[], k: number) {",
  "  let sum = 0;",
  "  for (let i = 0; i < k; i++) sum += a[i];",
  "  let best = sum;",
  "  for (let r = k; r < a.length; r++) {",
  "    sum += a[r] - a[r - k];",
  "    best = Math.max(best, sum);",
  "  }",
  "  return best;",
  "}",
];

/** Fixed-size sliding window: add the value entering, subtract the one leaving. */
export const maxWindowSum: Algorithm<WindowInput, ArrayState> = {
  meta: {
    id: "max-window-sum",
    topic: "sliding-window",
    title: "Maximum sum window of size k",
    complexity: { time: "O(n)", space: "O(1)" },
    code: { language: "ts", lines: windowCode },
  },
  *run({ array, k }): Generator<Yield, void, undefined> {
    const a = [...array];
    const size = Math.max(1, Math.min(k, a.length));
    let additions = 0;
    let sum = 0;
    for (let i = 0; i < size; i++) {
      sum += a[i] ?? 0;
      additions++;
    }
    let best = sum;
    let bestAt = 0;
    const win = (l: number): Yield["highlights"] => [
      ...mark([l], "active", "l"),
      ...mark([l + size - 1], "active", "r"),
    ];
    yield {
      line: 3,
      narration: `Sum the first window of ${size}: ${list(a.slice(0, size))} = ${sum}.`,
      state: { array: [...a], window: [0, size - 1] },
      vars: { k: size, sum, best },
      highlights: win(0),
      counters: { additions },
    };
    for (let r = size; r < a.length; r++) {
      const l = r - size + 1;
      sum += (a[r] ?? 0) - (a[r - size] ?? 0);
      additions += 2;
      const better = sum > best;
      if (better) {
        best = sum;
        bestAt = l;
      }
      yield {
        line: better ? 7 : 6,
        narration: `Slide right: add ${a[r]}, drop ${a[r - size]}. Sum is ${sum}${better ? `, a new best` : `; best stays ${best}`}.`,
        state: { array: [...a], window: [l, r] },
        vars: { k: size, l, r, sum, best },
        highlights: [...win(l), ...mark([r], "change")],
        counters: { additions },
      };
    }
    yield {
      line: 9,
      narration: `The best window is ${list(a.slice(bestAt, bestAt + size))}, summing to ${best}.`,
      state: { array: [...a], window: [bestAt, bestAt + size - 1] },
      vars: { k: size, best },
      highlights: mark(range(bestAt, bestAt + size - 1), "done"),
      counters: { additions },
    };
  },
};

const waterCode = [
  "function maxArea(h: number[]) {",
  "  let l = 0, r = h.length - 1, best = 0;",
  "  while (l < r) {",
  "    best = Math.max(best, Math.min(h[l], h[r]) * (r - l));",
  "    if (h[l] < h[r]) l++;",
  "    else r--;",
  "  }",
  "  return best;",
  "}",
];

/** Container with most water: always move the shorter wall, the only one that can help. */
export const maxArea: Algorithm<number[], ArrayState> = {
  meta: {
    id: "container-most-water",
    topic: "two-pointers",
    title: "Container with most water",
    complexity: { time: "O(n)", space: "O(1)" },
    code: { language: "ts", lines: waterCode },
  },
  *run(input): Generator<Yield, void, undefined> {
    const h = [...input];
    let l = 0;
    let r = h.length - 1;
    let best = 0;
    let bestPair: [number, number] = [0, Math.max(0, r)];
    let comparisons = 0;
    yield {
      line: 2,
      narration: `Each value is a wall's height. Start with the widest container: walls at 0 and ${r}.`,
      state: { array: [...h], window: [l, Math.max(l, r)] },
      vars: { l, r, best },
      highlights: h.length > 1 ? [...mark([l], "active", "l"), ...mark([r], "active", "r")] : [],
      counters: { comparisons },
    };
    while (l < r) {
      const area = Math.min(h[l] ?? 0, h[r] ?? 0) * (r - l);
      comparisons++;
      const better = area > best;
      if (better) {
        best = area;
        bestPair = [l, r];
      }
      const moveLeft = (h[l] ?? 0) < (h[r] ?? 0);
      yield {
        line: 4,
        narration: `Width ${r - l} × height min(${h[l]}, ${h[r]}) = ${area}${better ? ", a new best" : ""}. Move the shorter wall, ${moveLeft ? "l" : "r"}: the taller one can never do better with a narrower width.`,
        state: { array: [...h], window: [l, r] },
        vars: { l, r, area, best },
        highlights: [
          ...mark([l], moveLeft ? "compare" : "active", "l"),
          ...mark([r], moveLeft ? "active" : "compare", "r"),
        ],
        counters: { comparisons },
      };
      if (moveLeft) l++;
      else r--;
    }
    yield {
      line: 8,
      narration: `Most water: ${best}, between walls ${bestPair[0]} and ${bestPair[1]}.`,
      state: { array: [...h], window: bestPair },
      vars: { best },
      highlights: mark(bestPair, "done"),
      counters: { comparisons },
    };
  },
};
