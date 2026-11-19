/**
 * Every algorithm the Visualizer shows, with the input it opens on. Pages are generated
 * from this list at build time; a trace is recorded once per page, not per visit.
 */
import {
  binarySearch,
  bubbleSort,
  insertionSort,
  mergeSort,
  twoSum,
  type ArrayState,
} from "@shivumat/viz-algorithms";
import {
  recordTrace,
  type Algorithm,
  type AlgorithmMeta,
  type Json,
  type Trace,
} from "@shivumat/viz-core";

export interface Bound {
  max: number;
  formula: string;
}

export interface Entry {
  meta: AlgorithmMeta;
  summary: string;
  /** How the opening input reads in the page header. */
  inputLabel: string;
  bounds: Record<string, Bound>;
  /** Records the trace (viz-core recorder) in its interchange form. */
  trace: () => Trace<ArrayState>;
}

/** Builds an entry while keeping the algorithm's own input type (no casts). */
function entry<I extends Json>(
  algorithm: Algorithm<I, ArrayState>,
  input: I,
  details: { summary: string; inputLabel: string; bounds: Record<string, Bound> },
): Entry {
  return {
    meta: algorithm.meta,
    ...details,
    trace: () => recordTrace(algorithm, input).toTrace(),
  };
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
};

const sortInput = [5, 1, 4, 2, 8, 3];
const mergeInput = [38, 27, 43, 3, 9, 82, 10];
const searchInput = { array: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target: 23 };
const pairInput = { array: [1, 3, 4, 6, 8, 11, 14, 17], target: 19 };

export const ALGORITHMS: Entry[] = [
  entry(bubbleSort, sortInput, {
    summary: "Swap neighbours that are out of order until a pass makes no change.",
    inputLabel: sortInput.join(", "),
    bounds: {
      comparisons: { max: pairs(sortInput.length), formula: "n(n−1)/2" },
      swaps: { max: pairs(sortInput.length), formula: "n(n−1)/2, worst case" },
    },
  }),
  entry(insertionSort, sortInput, {
    summary: "Grow a sorted prefix by inserting each value where it belongs.",
    inputLabel: sortInput.join(", "),
    bounds: {
      comparisons: { max: pairs(sortInput.length), formula: "n(n−1)/2, worst case" },
      writes: {
        max: pairs(sortInput.length) + sortInput.length - 1,
        formula: "n(n−1)/2 + n − 1, worst case",
      },
    },
  }),
  entry(mergeSort, mergeInput, {
    summary: "Split in halves, sort each half, then merge the sorted halves.",
    inputLabel: mergeInput.join(", "),
    bounds: {
      comparisons: { max: nLogN(mergeInput.length), formula: "n⌈log₂ n⌉" },
      writes: { max: nLogN(mergeInput.length), formula: "n⌈log₂ n⌉" },
    },
  }),
  entry(binarySearch, searchInput, {
    summary: "Halve the range still in play at every step until the target is found or ruled out.",
    inputLabel: `${searchInput.array.join(", ")} · target ${searchInput.target}`,
    bounds: {
      comparisons: {
        max: 2 * Math.ceil(Math.log2(searchInput.array.length + 1)),
        formula: "2⌈log₂(n+1)⌉",
      },
    },
  }),
  entry(twoSum, pairInput, {
    summary: "Find two values that add up to a target, walking in from both ends.",
    inputLabel: `${pairInput.array.join(", ")} · target ${pairInput.target}`,
    bounds: {
      comparisons: { max: 2 * (pairInput.array.length - 1), formula: "2(n − 1)" },
    },
  }),
];

export function findEntry(topic: string, id: string): Entry | undefined {
  return ALGORITHMS.find((e) => e.meta.topic === topic && e.meta.id === id);
}
