/**
 * The algorithm catalogue, safe to run on the server (static pages) and in the browser
 * (custom input). Each definition knows its kind of input, its default, how to record a
 * trace and its worst-case bounds for a given input size.
 */
import {
  binarySearch,
  bstInsert,
  bubbleSort,
  heapSort,
  insertionSort,
  integerSqrt,
  maxArea,
  maxWindowSum,
  mergeSort,
  nextGreater,
  queue,
  quickSort,
  reverseList,
  rotatedSearch,
  selectionSort,
  stack,
  twoSum,
  type ArrayState,
} from "@shivumat/viz-algorithms";
import { recordTrace, type AlgorithmMeta, type SceneState, type Trace } from "@shivumat/viz-core";

/** What the stage draws: an array (bars) or a scene of nodes and edges. */
export type StageState = ArrayState | SceneState;

export interface Bound {
  max: number;
  formula: string;
}

/** What a reader can type: values, and a target for searching algorithms. */
export interface UserInput {
  values: number[];
  target?: number | undefined;
  /** Stack and queue runs: numbers are pushed or enqueued; words pop, dequeue or peek. */
  ops?: string[] | undefined;
}

export type Kind =
  | "sort"
  | "search"
  | "pair"
  | "window"
  | "rotated"
  | "number"
  | "stack"
  | "queue"
  | "list"
  | "tree";

/** Kinds whose input has a second field (target, target sum, window size). */
export const TARGET_KINDS: readonly Kind[] = ["search", "pair", "window", "rotated"];

export interface AlgorithmDef {
  meta: AlgorithmMeta;
  /**
   * sort, list, tree: values only; search: values and a target value; pair: values and a
   * target sum; stack, queue: a list of operations.
   */
  kind: Kind;
  summary: string;
  defaults: UserInput;
  record: (input: UserInput) => Trace<StageState>;
  bounds: (input: UserInput) => Record<string, Bound>;
}

const pairs = (n: number) => (n * (n - 1)) / 2;
const nLogN = (n: number) => (n <= 1 ? 0 : n * Math.ceil(Math.log2(n)));

export const TOPICS: Record<string, { title: string; summary: string }> = {
  sorting: {
    title: "Sorting",
    summary: "Put values in order, and count what it costs: comparisons, swaps and writes.",
  },
  searching: {
    title: "Searching",
    summary: "Find a value without looking at everything: rule out half the array at a time.",
  },
  "two-pointers": {
    title: "Two pointers",
    summary: "Walk inwards from both ends, moving whichever pointer can only help.",
  },
  "sliding-window": {
    title: "Sliding window",
    summary: "Keep a running answer for a range, adding what enters and removing what leaves.",
  },
  "stacks-and-queues": {
    title: "Stacks and queues",
    summary:
      "Last in, first out against first in, first out: the two orders much else is built on.",
  },
  "linked-lists": {
    title: "Linked lists",
    summary: "Values joined by pointers. Watch the arrows, not the boxes.",
  },
  trees: {
    title: "Trees",
    summary:
      "Hierarchies you can search in O(log n) when they stay balanced, and O(n) when they do not.",
  },
};

export const CATALOG: AlgorithmDef[] = [
  {
    meta: bubbleSort.meta,
    kind: "sort",
    summary: "Swap neighbours that are out of order until a pass makes no change.",
    defaults: { values: [5, 1, 4, 2, 8, 3] },
    record: ({ values }) => recordTrace(bubbleSort, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: pairs(n), formula: "n(n−1)/2" },
      swaps: { max: pairs(n), formula: "n(n−1)/2, worst case" },
    }),
  },
  {
    meta: insertionSort.meta,
    kind: "sort",
    summary: "Grow a sorted prefix by inserting each value where it belongs.",
    defaults: { values: [5, 1, 4, 2, 8, 3] },
    record: ({ values }) => recordTrace(insertionSort, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: pairs(n), formula: "n(n−1)/2, worst case" },
      writes: { max: pairs(n) + Math.max(0, n - 1), formula: "n(n−1)/2 + n − 1, worst case" },
    }),
  },
  {
    meta: mergeSort.meta,
    kind: "sort",
    summary: "Split in halves, sort each half, then merge the sorted halves.",
    defaults: { values: [38, 27, 43, 3, 9, 82, 10] },
    record: ({ values }) => recordTrace(mergeSort, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: nLogN(n), formula: "n⌈log₂ n⌉" },
      writes: { max: nLogN(n), formula: "n⌈log₂ n⌉" },
    }),
  },
  {
    meta: selectionSort.meta,
    kind: "sort",
    summary: "Find the smallest value left and swap it to the front, one place at a time.",
    defaults: { values: [29, 10, 14, 37, 13, 5] },
    record: ({ values }) => recordTrace(selectionSort, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: pairs(n), formula: "n(n−1)/2, always" },
      swaps: { max: Math.max(0, n - 1), formula: "n − 1" },
    }),
  },
  {
    meta: quickSort.meta,
    kind: "sort",
    summary: "Pick a pivot, move smaller values left of it, then sort each side.",
    defaults: { values: [33, 10, 55, 71, 29, 3, 18, 42] },
    record: ({ values }) => recordTrace(quickSort, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: pairs(n), formula: "n(n−1)/2 worst; about 1.39 n log₂ n on average" },
      swaps: { max: pairs(n), formula: "n(n−1)/2, worst case" },
    }),
  },
  {
    meta: heapSort.meta,
    kind: "sort",
    summary: "Build a max-heap in the array, then keep moving its top to the end.",
    defaults: { values: [4, 10, 3, 5, 1, 8, 7] },
    record: ({ values }) => recordTrace(heapSort, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: 2 * nLogN(n) + n, formula: "about 2n log₂ n" },
      swaps: { max: nLogN(n) + n, formula: "about n log₂ n" },
    }),
  },
  {
    meta: maxWindowSum.meta,
    kind: "window",
    summary: "Slide a window of k values along the array, updating its sum in O(1) per step.",
    defaults: { values: [2, 1, 5, 1, 3, 2, 6, 1], target: 3 },
    record: ({ values, target = 1 }) =>
      recordTrace(maxWindowSum, { array: values, k: target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      additions: { max: 2 * n, formula: "about 2n: one add and one subtract per slide" },
    }),
  },
  {
    meta: maxArea.meta,
    kind: "sort",
    summary: "Two walls hold the most water: move the shorter one inward, never the taller.",
    defaults: { values: [1, 8, 6, 2, 5, 4, 8, 3, 7] },
    record: ({ values }) => recordTrace(maxArea, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: Math.max(0, n - 1), formula: "n − 1" },
    }),
  },
  {
    meta: rotatedSearch.meta,
    kind: "rotated",
    summary:
      "A sorted array, rotated: one half is always in order, so you can still halve the search.",
    defaults: { values: [40, 52, 67, 81, 3, 9, 15, 22, 31], target: 15 },
    record: ({ values, target = 0 }) =>
      recordTrace(rotatedSearch, { array: values, target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: 3 * Math.ceil(Math.log2(n + 1)), formula: "3⌈log₂(n+1)⌉" },
    }),
  },
  {
    meta: integerSqrt.meta,
    kind: "number",
    summary:
      "Search the answers, not an array: halve the range of k until k² is as big as it can be.",
    defaults: { values: [30] },
    record: ({ values }) => recordTrace(integerSqrt, values[0] ?? 0).toTrace(),
    bounds: ({ values }) => ({
      comparisons: {
        max: Math.ceil(Math.log2((values[0] ?? 0) + 2)) + 1,
        formula: "⌈log₂(x+2)⌉ + 1",
      },
    }),
  },
  {
    meta: binarySearch.meta,
    kind: "search",
    summary: "Halve the range still in play at every step until the target is found or ruled out.",
    defaults: { values: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target: 23 },
    record: ({ values, target = 0 }) =>
      recordTrace(binarySearch, { array: values, target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: 2 * Math.ceil(Math.log2(n + 1)), formula: "2⌈log₂(n+1)⌉" },
    }),
  },
  {
    meta: twoSum.meta,
    kind: "pair",
    summary: "Find two values that add up to a target, walking in from both ends.",
    defaults: { values: [1, 3, 4, 6, 8, 11, 14, 17], target: 19 },
    record: ({ values, target = 0 }) => recordTrace(twoSum, { array: values, target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: Math.max(0, 2 * (n - 1)), formula: "2(n − 1)" },
    }),
  },
  {
    meta: stack.meta,
    kind: "stack",
    summary: "Push and pop at the same end: the last value in is the first value out.",
    defaults: { values: [], ops: ["3", "8", "5", "pop", "peek", "7", "pop", "pop"] },
    record: ({ ops = [] }) => recordTrace(stack, { ops }).toTrace(),
    bounds: ({ ops = [] }) => ({
      operations: { max: ops.length, formula: "one step per operation, O(1) each" },
    }),
  },
  {
    meta: queue.meta,
    kind: "queue",
    summary: "Join at the rear, leave from the front: the first value in is the first value out.",
    defaults: { values: [], ops: ["4", "9", "2", "dequeue", "6", "peek", "dequeue"] },
    record: ({ ops = [] }) => recordTrace(queue, { ops }).toTrace(),
    bounds: ({ ops = [] }) => ({
      operations: { max: ops.length, formula: "one step per operation, O(1) each" },
    }),
  },
  {
    meta: nextGreater.meta,
    kind: "list",
    summary:
      "Keep a stack of values still waiting for something bigger; each value is pushed and popped once.",
    defaults: { values: [4, 5, 2, 25, 7, 18] },
    record: ({ values }) => recordTrace(nextGreater, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      pushes: { max: n, formula: "n" },
      pops: { max: n, formula: "at most n" },
    }),
  },
  {
    meta: reverseList.meta,
    kind: "list",
    summary: "Turn every arrow around with three pointers and no extra memory.",
    defaults: { values: [1, 2, 3, 4, 5] },
    record: ({ values }) => recordTrace(reverseList, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      "pointer updates": { max: n, formula: "n, one per node" },
    }),
  },
  {
    meta: bstInsert.meta,
    kind: "tree",
    summary: "Each value walks down, left if smaller, right if not, until it finds an empty spot.",
    defaults: { values: [50, 30, 70, 20, 40, 60, 80, 35] },
    record: ({ values }) => recordTrace(bstInsert, values).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: pairs(n), formula: "n(n−1)/2, worst case (sorted input)" },
    }),
  },
];

export function findDef(topic: string, id: string): AlgorithmDef | undefined {
  return CATALOG.find((d) => d.meta.topic === topic && d.meta.id === id);
}

export const LIMITS = { minValues: 2, maxValues: 40, min: -999, max: 999 } as const;

export type ParseResult =
  | { ok: true; input: UserInput; note?: string | undefined }
  | { ok: false; field: "values" | "target"; error: string };

/** Parses what a reader typed. Errors say what is wrong and how to fix it. */
const OP_WORDS: Partial<Record<Kind, readonly string[]>> = {
  stack: ["pop", "peek"],
  queue: ["dequeue", "peek"],
};

const MAX_VALUES: Partial<Record<Kind, number>> = { list: 10, tree: 15 };
const MIN_VALUES: Partial<Record<Kind, number>> = { list: 1, tree: 1 };

/** Words an operations input accepts (stack: pop, peek; queue: dequeue, peek). */
export function opWords(kind: Kind): readonly string[] | undefined {
  return OP_WORDS[kind];
}

function parseNumber(text: string): ParseResult {
  const t = text.trim();
  if (!/^\d+$/.test(t))
    return { ok: false, field: "values", error: "Enter one whole number, like 30." };
  const x = Number(t);
  if (x > 2000) return { ok: false, field: "values", error: "Use a number from 0 to 2000." };
  return { ok: true, input: { values: [x] } };
}

export function parseInput(kind: Kind, valuesText: string, targetText: string): ParseResult {
  if (kind === "number") return parseNumber(valuesText);
  const words = OP_WORDS[kind];
  if (words) {
    const ops = valuesText
      .split(/[\s,;]+/)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    if (ops.length === 0) {
      return {
        ok: false,
        field: "values",
        error: `Enter some operations, like: 3, 8, ${words[0] ?? ""}, ${words[1] ?? ""}.`,
      };
    }
    if (ops.length > 24) {
      return {
        ok: false,
        field: "values",
        error: `Use at most 24 operations (you entered ${ops.length}).`,
      };
    }
    for (const op of ops) {
      const isNumber = /^-?\d+$/.test(op);
      if (!isNumber && !words.includes(op)) {
        return {
          ok: false,
          field: "values",
          error: `"${op}" is not an operation. Use numbers to add, or ${words.join(" / ")}.`,
        };
      }
      if (isNumber && Math.abs(Number(op)) > 999) {
        return {
          ok: false,
          field: "values",
          error: `${op} is out of range. Use numbers from -999 to 999.`,
        };
      }
    }
    return { ok: true, input: { values: [], ops } };
  }
  const parts = valuesText
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const minValues = MIN_VALUES[kind] ?? LIMITS.minValues;
  const maxValues = MAX_VALUES[kind] ?? LIMITS.maxValues;
  if (parts.length < minValues) {
    return {
      ok: false,
      field: "values",
      error:
        minValues === 1
          ? "Enter at least one number."
          : `Enter at least ${minValues} numbers, separated by commas.`,
    };
  }
  if (parts.length > maxValues) {
    return {
      ok: false,
      field: "values",
      error: `Use at most ${maxValues} numbers so the picture stays readable (you entered ${parts.length}).`,
    };
  }
  const values: number[] = [];
  for (const p of parts) {
    if (!/^-?\d+$/.test(p))
      return {
        ok: false,
        field: "values",
        error: `"${p}" is not a whole number. Use integers like 7 or -3.`,
      };
    const n = Number(p);
    if (n < LIMITS.min || n > LIMITS.max) {
      return {
        ok: false,
        field: "values",
        error: `${n} is out of range. Use numbers from ${LIMITS.min} to ${LIMITS.max}.`,
      };
    }
    values.push(n);
  }
  if (kind === "sort" || kind === "list" || kind === "tree") return { ok: true, input: { values } };

  if (kind === "window") {
    const k = Number(targetText.trim());
    if (!Number.isInteger(k) || k < 1 || k > values.length) {
      return {
        ok: false,
        field: "target",
        error: `Enter a window size from 1 to ${values.length}.`,
      };
    }
    return { ok: true, input: { values, target: k } };
  }

  const t = targetText.trim();
  if (!/^-?\d+$/.test(t))
    return { ok: false, field: "target", error: "Enter a whole-number target, like 23." };
  const target = Number(t);
  if (target < LIMITS.min * 2 || target > LIMITS.max * 2) {
    return {
      ok: false,
      field: "target",
      error: `Use a target from ${LIMITS.min * 2} to ${LIMITS.max * 2}.`,
    };
  }
  if (kind === "rotated") {
    const drops = values.filter((v, i) => i + 1 < values.length && v > (values[i + 1] ?? v)).length;
    const distinct = new Set(values).size === values.length;
    const wraps = drops === 0 || (drops === 1 && (values.at(-1) ?? 0) < (values[0] ?? 0));
    if (!distinct || !wraps) {
      return {
        ok: false,
        field: "values",
        error:
          "Enter distinct values that are sorted and then rotated, like 40, 52, 67, 3, 9, 15 (it rises, drops once, then rises again).",
      };
    }
    return { ok: true, input: { values, target } };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const wasSorted = sorted.every((v, i) => v === values[i]);
  return {
    ok: true,
    input: { values: sorted, target },
    note: wasSorted ? undefined : "Sorted for you: this algorithm needs the values in order.",
  };
}

/** A random input of the right kind, for the Random button. */
export function randomInput(kind: Kind, rand: () => number = Math.random): UserInput {
  const words = OP_WORDS[kind];
  const num = () => String(1 + Math.floor(rand() * 99));
  if (words) {
    const ops = Array.from({ length: 8 }, (_, i) =>
      i < 2 || rand() < 0.55 ? num() : (words[Math.floor(rand() * words.length)] ?? "peek"),
    );
    return { values: [], ops };
  }
  if (kind === "number") return { values: [5 + Math.floor(rand() * 400)] };
  if (kind === "window") {
    const values = Array.from(
      { length: 7 + Math.floor(rand() * 4) },
      () => 1 + Math.floor(rand() * 9),
    );
    return { values, target: 2 + Math.floor(rand() * 3) };
  }
  if (kind === "rotated") {
    const sorted = [...new Set(Array.from({ length: 9 }, () => 1 + Math.floor(rand() * 99)))].sort(
      (a, b) => a - b,
    );
    const k = Math.floor(rand() * sorted.length);
    const values = [...sorted.slice(k), ...sorted.slice(0, k)];
    return {
      values,
      target: rand() < 0.8 ? (values[Math.floor(rand() * values.length)] ?? 0) : 100,
    };
  }
  if (kind === "list") {
    return {
      values: Array.from({ length: 3 + Math.floor(rand() * 4) }, () => 1 + Math.floor(rand() * 99)),
    };
  }
  if (kind === "tree") {
    const picked = Array.from(
      { length: 7 + Math.floor(rand() * 5) },
      () => 1 + Math.floor(rand() * 99),
    );
    return { values: [...new Set(picked)] };
  }
  const n = 6 + Math.floor(rand() * 5);
  const values = Array.from({ length: n }, () => 1 + Math.floor(rand() * 99));
  if (kind === "sort") return { values };
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const at = () => sorted[Math.floor(rand() * sorted.length)] ?? 0;
  if (kind === "search") return { values: sorted, target: rand() < 0.8 ? at() : 100 };
  // pair: usually a real pair sum, sometimes one that doesn't exist.
  const i = Math.floor(rand() * sorted.length);
  let j = Math.floor(rand() * sorted.length);
  if (j === i) j = (i + 1) % sorted.length;
  return { values: sorted, target: rand() < 0.8 ? (sorted[i] ?? 0) + (sorted[j] ?? 0) : 1 };
}
