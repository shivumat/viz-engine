import type { Algorithm, StepYield } from "@shivumat/viz-core";
import { list, mark, range, type ArrayState } from "./shared.js";
import { act, compared } from "./actions.js";

type Yield = StepYield<ArrayState>;

const selectionCode = [
  "function selectionSort(a: number[]) {",
  "  for (let i = 0; i < a.length - 1; i++) {",
  "    let min = i;",
  "    for (let j = i + 1; j < a.length; j++) {",
  "      if (a[j] < a[min]) min = j;",
  "    }",
  "    [a[i], a[min]] = [a[min], a[i]];",
  "  }",
  "  return a;",
  "}",
];

/** Selection sort: find the smallest remaining value, swap it into place. */
/** Up to four values including the answer, in numeric order, so its position isn't a giveaway. */
function pickValues(values: readonly string[], answer: string): string[] {
  const others = values.filter((v) => v !== answer).sort((x, y) => Number(x) - Number(y));
  return [answer, ...others.slice(0, 3)].sort((x, y) => Number(x) - Number(y));
}

export const selectionSort: Algorithm<number[], ArrayState> = {
  meta: {
    id: "selection-sort",
    topic: "sorting",
    title: "Selection sort",
    complexity: { time: "O(n²)", space: "O(1)" },
    code: { language: "ts", lines: selectionCode },
  },
  *run(input): Generator<Yield, void, undefined> {
    const a = [...input];
    const n = a.length;
    let comparisons = 0;
    let swaps = 0;
    const c = () => ({ comparisons, swaps });
    yield {
      line: 1,
      narration: `Start with the array ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: [],
      counters: c(),
      action: act("start", []),
    };
    for (let i = 0; i < n - 1; i++) {
      let min = i;
      yield {
        line: 3,
        narration: `Pass ${i + 1}: assume ${a[i]} at index ${i} is the smallest of what is left.`,
        state: { array: [...a], window: [i, n - 1] },
        vars: { i, min },
        highlights: [...mark(range(0, i - 1), "done"), ...mark([i], "active", "min")],
        counters: c(),
        action: act("candidate", [i]),
      };
      for (let j = i + 1; j < n; j++) {
        comparisons++;
        const best = min;
        const smaller = (a[j] ?? 0) < (a[min] ?? 0);
        if (smaller) min = j;
        yield {
          line: 5,
          narration: smaller
            ? `${a[j]} is smaller: it becomes the new minimum.`
            : `${a[j]} is not smaller than ${a[min]}.`,
          state: { array: [...a], window: [i, n - 1] },
          vars: { i, j, min },
          highlights: [
            ...mark(range(0, i - 1), "done"),
            ...mark([min], "active", "min"),
            ...(j !== min ? mark([j], "compare", "j") : []),
          ],
          counters: c(),
          action: compared([j, best], a[j] ?? 0, a[best] ?? 0),
        };
      }
      const left = [...new Set(a.slice(i).map(String))];
      const lands = String(a[min] ?? 0);
      if (min !== i) {
        [a[i], a[min]] = [a[min] ?? 0, a[i] ?? 0];
        swaps++;
      }
      const choices = pickValues(left, lands);
      yield {
        predict:
          choices.length < 2
            ? undefined
            : {
                question: `Pass ${i + 1} has scanned the rest. Which value goes to index ${i}?`,
                choices,
                answer: choices.indexOf(lands),
                explanation: `Selection sort puts the smallest remaining value, ${lands}, into index ${i}.`,
              },
        line: 7,
        narration:
          min !== i ? `Swap the minimum ${a[i]} into index ${i}.` : `${a[i]} is already in place.`,
        state: { array: [...a], window: [i, n - 1] },
        vars: { i, min },
        highlights: [
          ...mark(range(0, i - 1), "done"),
          ...mark(min !== i ? [i, min] : [i], "change"),
        ],
        counters: c(),
        action: min !== i ? act("swap", [i, min], { settles: i }) : act("settle", [i]),
      };
    }
    yield {
      line: 9,
      narration: `The array is sorted: ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: mark(range(0, n - 1), "done"),
      counters: c(),
      action: act("finish", []),
    };
  },
};

const quickCode = [
  "function quickSort(a: number[], lo = 0, hi = a.length - 1) {",
  "  if (lo >= hi) return;",
  "  const pivot = a[hi];",
  "  let i = lo;",
  "  for (let j = lo; j < hi; j++) {",
  "    if (a[j] < pivot) { [a[i], a[j]] = [a[j], a[i]]; i++; }",
  "  }",
  "  [a[i], a[hi]] = [a[hi], a[i]];",
  "  quickSort(a, lo, i - 1);",
  "  quickSort(a, i + 1, hi);",
  "}",
];

/** Quick sort (Lomuto partition): values smaller than the pivot move left of it. */
export const quickSort: Algorithm<number[], ArrayState> = {
  meta: {
    id: "quick-sort",
    topic: "sorting",
    title: "Quick sort",
    complexity: { time: "O(n log n) average, O(n²) worst", space: "O(log n)" },
    code: { language: "ts", lines: quickCode },
  },
  *run(input): Generator<Yield, void, undefined> {
    const a = [...input];
    const n = a.length;
    let comparisons = 0;
    let swaps = 0;
    const settled = new Set<number>();
    const c = () => ({ comparisons, swaps });
    const done = () => mark([...settled], "done");

    function* sort(lo: number, hi: number): Generator<Yield, void, undefined> {
      if (lo > hi) return;
      if (lo === hi) {
        settled.add(lo);
        yield {
          line: 2,
          narration: `One value, ${a[lo]}, is already in place.`,
          state: { array: [...a], window: [lo, hi] },
          vars: { lo, hi },
          highlights: done(),
          counters: c(),
          action: act("settle", [lo]),
        };
        return;
      }
      const pivot = a[hi] ?? 0;
      let i = lo;
      yield {
        line: 3,
        narration: `Partition indices ${lo} to ${hi} around the pivot ${pivot}.`,
        state: { array: [...a], window: [lo, hi] },
        vars: { lo, hi, pivot, i },
        highlights: [...done(), ...mark([hi], "active", "pivot"), ...mark([i], "evidence", "i")],
        counters: c(),
        action: act("partition", [lo, hi], { pivot }),
      };
      for (let j = lo; j < hi; j++) {
        comparisons++;
        const value = a[j] ?? 0;
        const before = i;
        const less = value < pivot;
        if (less) {
          if (i !== j) {
            [a[i], a[j]] = [a[j] ?? 0, a[i] ?? 0];
            swaps++;
          }
          i++;
        }
        yield {
          line: 6,
          narration: less
            ? `${a[i - 1]} < ${pivot}: move it to the left part.`
            : `${a[j]} ≥ ${pivot}: leave it on the right.`,
          state: { array: [...a], window: [lo, hi] },
          vars: { lo, hi, pivot, i, j },
          highlights: [
            ...done(),
            ...mark([hi], "active", "pivot"),
            ...mark([j], less ? "change" : "compare", "j"),
            ...(i <= hi ? mark([i], "evidence", "i") : []),
          ],
          counters: c(),
          action:
            less && before !== j
              ? act("swap", [before, j], { left: value, right: pivot, relation: "<" })
              : compared([j, hi], value, pivot),
        };
      }
      if (i !== hi) {
        [a[i], a[hi]] = [a[hi] ?? 0, a[i] ?? 0];
        swaps++;
      }
      settled.add(i);
      const pivotMoved = i !== hi;
      yield {
        line: 8,
        narration: `Put the pivot ${pivot} between the parts: index ${i} is its final place.`,
        state: { array: [...a], window: [lo, hi] },
        vars: { lo, hi, pivot, i },
        highlights: done(),
        counters: c(),
        action: pivotMoved ? act("swap", [i, hi], { settles: i }) : act("settle", [i]),
      };
      yield* sort(lo, i - 1);
      yield* sort(i + 1, hi);
    }

    yield {
      line: 1,
      narration: `Start with the array ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: [],
      counters: c(),
      action: act("start", []),
    };
    yield* sort(0, n - 1);
    yield {
      line: 11,
      narration: `The array is sorted: ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: mark(range(0, n - 1), "done"),
      counters: c(),
      action: act("finish", []),
    };
  },
};

const heapCode = [
  "function heapSort(a: number[]) {",
  "  for (let i = (a.length >> 1) - 1; i >= 0; i--) siftDown(a, i, a.length);",
  "  for (let end = a.length - 1; end > 0; end--) {",
  "    [a[0], a[end]] = [a[end], a[0]];",
  "    siftDown(a, 0, end);",
  "  }",
  "}",
  "function siftDown(a: number[], i: number, size: number) {",
  "  for (;;) {",
  "    let big = i; const l = 2 * i + 1, r = l + 1;",
  "    if (l < size && a[l] > a[big]) big = l;",
  "    if (r < size && a[r] > a[big]) big = r;",
  "    if (big === i) return;",
  "    [a[i], a[big]] = [a[big], a[i]]; i = big;",
  "  }",
  "}",
];

/** Heap sort: build a max-heap in place, then repeatedly move the maximum to the end. */
export const heapSort: Algorithm<number[], ArrayState> = {
  meta: {
    id: "heap-sort",
    topic: "sorting",
    title: "Heap sort",
    complexity: { time: "O(n log n)", space: "O(1)" },
    code: { language: "ts", lines: heapCode },
  },
  *run(input): Generator<Yield, void, undefined> {
    const a = [...input];
    const n = a.length;
    let comparisons = 0;
    let swaps = 0;
    const c = () => ({ comparisons, swaps });

    function* siftDown(start: number, size: number): Generator<Yield, void, undefined> {
      let i = start;
      for (;;) {
        let big = i;
        const l = 2 * i + 1;
        const r = l + 1;
        if (l < size) {
          comparisons++;
          if ((a[l] ?? 0) > (a[big] ?? 0)) big = l;
        }
        if (r < size) {
          comparisons++;
          if ((a[r] ?? 0) > (a[big] ?? 0)) big = r;
        }
        const kids = [l, r].filter((k) => k < size);
        if (kids.length === 0 || big === i) return;
        yield {
          line: 11,
          narration: `${a[big]} is the larger child of ${a[i]}: they swap so the parent is bigger.`,
          state: { array: [...a], window: [0, size - 1] },
          vars: { i, big, size },
          highlights: [
            ...mark(range(size, n - 1), "done"),
            ...mark([i], "active", "i"),
            ...mark(kids, "compare"),
          ],
          counters: c(),
          action: compared([i, big], a[i] ?? 0, a[big] ?? 0),
        };
        [a[i], a[big]] = [a[big] ?? 0, a[i] ?? 0];
        swaps++;
        yield {
          line: 14,
          narration: `Swap: ${a[i]} moves up, ${a[big]} moves down.`,
          state: { array: [...a], window: [0, size - 1] },
          vars: { i, big, size },
          highlights: [...mark(range(size, n - 1), "done"), ...mark([i, big], "change")],
          counters: c(),
          action: act("swap", [i, big]),
        };
        i = big;
      }
    }

    yield {
      line: 1,
      narration: `Start with ${list(a)}. First build a max-heap: every parent at least as big as its children.`,
      state: { array: [...a] },
      vars: {},
      highlights: [],
      counters: c(),
      action: act("start", []),
    };
    for (let i = (n >> 1) - 1; i >= 0; i--) yield* siftDown(i, n);
    yield {
      line: 2,
      narration: `Max-heap built: the largest value, ${a[0]}, is at the root (index 0).`,
      state: { array: [...a] },
      vars: {},
      highlights: mark([0], "active", "max"),
      counters: c(),
      action: act("milestone", n > 0 ? [0] : []),
    };
    for (let end = n - 1; end > 0; end--) {
      [a[0], a[end]] = [a[end] ?? 0, a[0] ?? 0];
      swaps++;
      yield {
        line: 4,
        narration: `Move the maximum ${a[end]} to index ${end}, its final place; the heap shrinks by one.`,
        state: { array: [...a], window: [0, end - 1] },
        vars: { end },
        highlights: mark(range(end, n - 1), "done"),
        counters: c(),
        action: act("swap", [0, end], { settles: end }),
      };
      yield* siftDown(0, end);
    }
    yield {
      line: 7,
      narration: `The array is sorted: ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: mark(range(0, n - 1), "done"),
      counters: c(),
      action: act("finish", []),
    };
  },
};
