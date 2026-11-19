/**
 * Every algorithm the Visualizer shows, with the input it opens on. Pages are generated
 * from this list at build time; a trace is recorded once per page, not per visit.
 */
import { bubbleSort, insertionSort, mergeSort, type ArrayState } from "@shivumat/viz-algorithms";
import type { Algorithm, Trace } from "@shivumat/viz-core";

interface Entry {
  algorithm: Algorithm<number[], ArrayState>;
  input: number[];
  summary: string;
}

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
  },
  {
    algorithm: insertionSort,
    input: [5, 1, 4, 2, 8, 3],
    summary: "Grow a sorted prefix by inserting each value where it belongs.",
  },
  {
    algorithm: mergeSort,
    input: [38, 27, 43, 3, 9, 82, 10],
    summary: "Split in halves, sort each half, then merge the sorted halves.",
  },
];

export function findEntry(topic: string, id: string): Entry | undefined {
  return ALGORITHMS.find((e) => e.algorithm.meta.topic === topic && e.algorithm.meta.id === id);
}

/** Runs the generator and numbers its steps (the hand-written recorder replaces this). */
export function traceOf(entry: Entry): Trace<ArrayState> {
  const steps = [...entry.algorithm.run(entry.input)].map((s, index) => ({ index, ...s }));
  return { version: 1, algorithm: entry.algorithm.meta, input: entry.input, steps };
}
