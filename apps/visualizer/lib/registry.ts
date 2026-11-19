/**
 * Every algorithm the Visualizer shows, with the input it opens on. Pages are generated
 * from this list at build time; a trace is recorded once per page, not per visit.
 */
import { bubbleSort, insertionSort, mergeSort, type ArrayState } from "@shivumat/viz-algorithms";
import { recordTrace, type Algorithm, type Trace } from "@shivumat/viz-core";

export interface Bound {
  max: number;
  formula: string;
}

interface Entry {
  algorithm: Algorithm<number[], ArrayState>;
  input: number[];
  summary: string;
  /** Worst-case cost for an input of n values, per counter. */
  bounds: (n: number) => Record<string, Bound>;
}

const pairs = (n: number) => (n * (n - 1)) / 2;
const nLogN = (n: number) => (n <= 1 ? 0 : n * Math.ceil(Math.log2(n)));

export const TOPICS: Record<string, { title: string; summary: string }> = {
  sorting: {
    title: "Sorting",
    summary: "Put values in order, and count what it costs: comparisons, swaps and writes.",
  },
};

export const ALGORITHMS: Entry[] = [
  {
    algorithm: bubbleSort,
    input: [5, 1, 4, 2, 8, 3],
    summary: "Swap neighbours that are out of order until a pass makes no change.",
    bounds: (n) => ({
      comparisons: { max: pairs(n), formula: "n(n−1)/2" },
      swaps: { max: pairs(n), formula: "n(n−1)/2, worst case" },
    }),
  },
  {
    algorithm: insertionSort,
    input: [5, 1, 4, 2, 8, 3],
    summary: "Grow a sorted prefix by inserting each value where it belongs.",
    bounds: (n) => ({
      comparisons: { max: pairs(n), formula: "n(n−1)/2, worst case" },
      writes: { max: pairs(n) + Math.max(0, n - 1), formula: "n(n−1)/2 + n − 1, worst case" },
    }),
  },
  {
    algorithm: mergeSort,
    input: [38, 27, 43, 3, 9, 82, 10],
    summary: "Split in halves, sort each half, then merge the sorted halves.",
    bounds: (n) => ({
      comparisons: { max: nLogN(n), formula: "n⌈log₂ n⌉" },
      writes: { max: nLogN(n), formula: "n⌈log₂ n⌉" },
    }),
  },
];

export function findEntry(topic: string, id: string): Entry | undefined {
  return ALGORITHMS.find((e) => e.algorithm.meta.topic === topic && e.algorithm.meta.id === id);
}

/** Records the trace at build time (viz-core recorder) and exports it for the page. */
export function traceOf(entry: Entry): Trace<ArrayState> {
  return recordTrace(entry.algorithm, entry.input).toTrace();
}
