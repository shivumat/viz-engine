/**
 * The algorithm catalogue, safe to run on the server (static pages) and in the browser
 * (custom input). Each definition knows its kind of input, its default, how to record a
 * trace and its worst-case bounds for a given input size.
 */
import {
  bfs,
  binarySearch,
  bstDelete,
  bstInsert,
  bstLca,
  hashChaining,
  hashProbing,
  listCycle,
  listDelete,
  listInsertSorted,
  listMerge,
  minHeap,
  ringBuffer,
  traversal,
  trie,
  bubbleSort,
  dfs,
  dijkstra,
  gridBfs,
  topoSort,
  unionFind,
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
  /** The start node of a graph search. */
  start?: string | undefined;
  /** A second number (the q of an LCA pair). */
  target2?: number | undefined;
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
  | "tree"
  | "heap"
  | "treeTarget"
  | "treePair"
  | "words"
  | "listTarget"
  | "cycle"
  | "twoLists"
  | "hash"
  | "graph"
  | "digraph"
  | "wgraph"
  | "unions"
  | "grid";

/** Kinds whose input has a second field (target, target sum, window size). */
export const TARGET_KINDS: readonly Kind[] = [
  "search",
  "pair",
  "window",
  "rotated",
  "treeTarget",
  "treePair",
  "listTarget",
  "cycle",
  "hash",
  "graph",
  "wgraph",
];

/** Labels and hints for a kind's input fields. */
export function fieldSpec(kind: Kind): {
  values: string;
  hint: string;
  target?: string;
  /** Short label for the summary line. */
  short?: string;
} {
  switch (kind) {
    case "stack":
      return {
        values: "Operations",
        hint: "Numbers push; pop and peek do what they say. Up to 24, separated by commas.",
      };
    case "queue":
      return {
        values: "Operations",
        hint: "Numbers enqueue; dequeue and peek do what they say. Up to 24, separated by commas.",
      };
    case "heap":
      return {
        values: "Operations",
        hint: "Numbers push; pop takes the minimum; peek reads it. Up to 24, separated by commas.",
      };
    case "words":
      return {
        values: "Words",
        hint: "Lowercase words to insert; start one with ? to search for it, e.g. cat, car, ?ca, ?car.",
      };
    case "twoLists":
      return {
        values: "Two lists",
        hint: "Two lists of numbers separated by |, e.g. 1, 4, 7 | 2, 3, 9 (each sorted for you).",
      };
    case "number":
      return { values: "x", hint: "One whole number from 0 to 2000." };
    case "pair":
      return {
        values: "Values",
        hint: "Whole numbers, separated by commas; sorted for you if needed.",
        target: "Target sum",
        short: "sum",
      };
    case "search":
      return {
        values: "Values",
        hint: "Whole numbers, separated by commas; sorted for you if needed.",
        target: "Target",
      };
    case "window":
      return {
        values: "Values",
        hint: "Whole numbers, separated by commas.",
        target: "Window size k",
        short: "k",
      };
    case "rotated":
      return {
        values: "Values",
        hint: "Distinct values, sorted and then rotated.",
        target: "Target",
      };
    case "treeTarget":
      return {
        values: "Values",
        hint: "Up to 15 numbers, inserted in this order.",
        target: "Delete",
        short: "delete",
      };
    case "treePair":
      return {
        values: "Values",
        hint: "Up to 15 distinct numbers, inserted in this order.",
        target: "Two values p, q",
        short: "p, q",
      };
    case "listTarget":
      return { values: "List", hint: "Up to 10 numbers.", target: "Value", short: "value" };
    case "cycle":
      return {
        values: "List",
        hint: "Up to 10 numbers.",
        target: "Last node points to index (-1 for none)",
        short: "loops to",
      };
    case "hash":
      return {
        values: "Keys",
        hint: "Up to 16 whole-number keys.",
        target: "Table size",
        short: "size",
      };
    case "graph":
      return {
        values: "Edges",
        hint: "Undirected edges like A-B, B-C, C-D (names up to 3 letters or digits; at most 10 nodes).",
        target: "Start node",
        short: "from",
      };
    case "wgraph":
      return {
        values: "Weighted edges",
        hint: "Edges with weights 1–99 like A-B:4, B-C:1 (at most 10 nodes).",
        target: "Start node",
        short: "from",
      };
    case "digraph":
      return {
        values: "Directed edges",
        hint: "A-B means A comes before B, e.g. course 101-201 means take 101 before 201 (names up to 3 letters or digits; at most 10 nodes).",
      };
    case "unions":
      return { values: "Unions", hint: "Pairs of numbers 0–9 to join, like 0-1, 2-3, 1-3." };
    case "grid":
      return {
        values: "Grid",
        hint: "Rows separated by /. S start, E end, # wall, . open; up to 8 × 8, e.g. S..#/.#../...E.",
      };
    default:
      return { values: "Values", hint: "Whole numbers from -999 to 999, separated by commas." };
  }
}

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
  heaps: {
    title: "Heaps",
    summary:
      "A tree kept in an array, where every parent beats its children: the minimum is always on top.",
  },
  tries: {
    title: "Tries",
    summary: "Words stored letter by letter, so words with the same prefix share a path.",
  },
  graphs: {
    title: "Graphs",
    summary:
      "Nodes and edges: search them breadth-first or depth-first, order them, find shortest paths, group them.",
  },
  hashing: {
    title: "Hashing",
    summary:
      "Turn a key into a slot number; the interesting part is what happens when two keys collide.",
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
    meta: ringBuffer.meta,
    kind: "queue",
    summary:
      "A queue in a fixed ring of slots: head and tail chase each other round, and nothing ever moves.",
    defaults: { values: [], ops: ["1", "2", "3", "4", "dequeue", "dequeue", "5", "6", "7", "8"] },
    record: ({ ops = [] }) => recordTrace(ringBuffer, { ops }).toTrace(),
    bounds: ({ ops = [] }) => ({
      operations: { max: ops.length, formula: "one step per operation, O(1) each" },
    }),
  },
  {
    meta: listInsertSorted.meta,
    kind: "listTarget",
    summary: "Walk to the last smaller node, then relink two pointers. No values move.",
    defaults: { values: [3, 8, 12, 20], target: 10 },
    record: ({ values, target = 0 }) => recordTrace(listInsertSorted, { values, target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({ comparisons: { max: n, formula: "n" } }),
  },
  {
    meta: listDelete.meta,
    kind: "listTarget",
    summary: "Point the previous node past the one you remove.",
    defaults: { values: [7, 4, 9, 1, 6], target: 9 },
    record: ({ values, target = 0 }) => recordTrace(listDelete, { values, target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({ comparisons: { max: n, formula: "n" } }),
  },
  {
    meta: listCycle.meta,
    kind: "cycle",
    summary:
      "Two pointers, one twice as fast: if the list loops, the fast one catches the slow one.",
    defaults: { values: [3, 1, 4, 1, 5, 9, 2], target: 2 },
    record: ({ values, target = -1 }) => recordTrace(listCycle, { values, target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      moves: { max: 6 * n, formula: "O(n): fast laps slow within one loop" },
    }),
  },
  {
    meta: listMerge.meta,
    kind: "twoLists",
    summary: "Repeatedly take the smaller of the two heads; attach whatever is left at the end.",
    defaults: { values: [], ops: ["1", "4", "7", "10", "|", "2", "3", "8", "12"] },
    record: ({ ops = [] }) => {
      const cut = ops.indexOf("|");
      const a = (cut < 0 ? ops : ops.slice(0, cut)).map(Number);
      const b = cut < 0 ? [] : ops.slice(cut + 1).map(Number);
      return recordTrace(listMerge, { a, b }).toTrace();
    },
    bounds: ({ ops = [] }) => ({
      comparisons: {
        max: Math.max(0, ops.filter((o) => o !== "|").length - 1),
        formula: "n + m − 1",
      },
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
  {
    meta: traversal("in-order").meta,
    kind: "tree",
    summary:
      "Left subtree, the node, right subtree: on a search tree this reads the values in sorted order.",
    defaults: { values: [50, 30, 70, 20, 40, 60, 80] },
    record: ({ values }) => recordTrace(traversal("in-order"), values).toTrace(),
    bounds: ({ values: { length: n } }) => ({ visits: { max: n, formula: "n" } }),
  },
  {
    meta: traversal("pre-order").meta,
    kind: "tree",
    summary: "The node first, then its subtrees: the order you would copy a tree in.",
    defaults: { values: [50, 30, 70, 20, 40, 60, 80] },
    record: ({ values }) => recordTrace(traversal("pre-order"), values).toTrace(),
    bounds: ({ values: { length: n } }) => ({ visits: { max: n, formula: "n" } }),
  },
  {
    meta: traversal("post-order").meta,
    kind: "tree",
    summary: "Both subtrees first, then the node: the order you would delete a tree in.",
    defaults: { values: [50, 30, 70, 20, 40, 60, 80] },
    record: ({ values }) => recordTrace(traversal("post-order"), values).toTrace(),
    bounds: ({ values: { length: n } }) => ({ visits: { max: n, formula: "n" } }),
  },
  {
    meta: traversal("level-order").meta,
    kind: "tree",
    summary: "Level by level with a queue: breadth-first search on a tree.",
    defaults: { values: [50, 30, 70, 20, 40, 60, 80] },
    record: ({ values }) => recordTrace(traversal("level-order"), values).toTrace(),
    bounds: ({ values: { length: n } }) => ({ visits: { max: n, formula: "n" } }),
  },
  {
    meta: bstDelete.meta,
    kind: "treeTarget",
    summary:
      "Three cases: a leaf goes, a single child moves up, two children borrow the successor's value.",
    defaults: { values: [50, 30, 70, 20, 40, 60, 80, 65], target: 70 },
    record: ({ values, target = 0 }) => recordTrace(bstDelete, { values, target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: 2 * n, formula: "O(h), at most about 2h" },
    }),
  },
  {
    meta: bstLca.meta,
    kind: "treePair",
    summary: "Walk down from the root until the two values stop being on the same side.",
    defaults: { values: [50, 30, 70, 20, 40, 60, 80, 35, 45], target: 35, target2: 45 },
    record: ({ values, target = 0, target2 = 0 }) =>
      recordTrace(bstLca, { values, p: target, q: target2 }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      comparisons: { max: 2 * n, formula: "O(h): two per level" },
    }),
  },
  {
    meta: minHeap.meta,
    kind: "heap",
    summary: "Push sifts up, pop sifts down; watch the tree and its array move together.",
    defaults: { values: [], ops: ["50", "20", "70", "10", "40", "5", "pop", "pop", "30"] },
    record: ({ ops = [] }) => recordTrace(minHeap, { ops }).toTrace(),
    bounds: ({ ops = [] }) => ({
      comparisons: {
        max: 2 * ops.length * Math.max(1, Math.ceil(Math.log2(ops.length + 1))),
        formula: "O(log n) per operation",
      },
    }),
  },
  {
    meta: trie.meta,
    kind: "words",
    summary:
      "Each letter is a step down; shared prefixes are stored once. ✓ marks where a word ends.",
    defaults: { values: [], ops: ["car", "cart", "cat", "dog", "do", "?ca", "?cat", "?dot"] },
    record: ({ ops = [] }) => recordTrace(trie, { words: ops }).toTrace(),
    bounds: ({ ops = [] }) => ({
      "letters walked": { max: ops.join("").replace(/\?/g, "").length, formula: "total letters" },
    }),
  },
  {
    meta: hashChaining.meta,
    kind: "hash",
    summary: "Keys that collide share a bucket and line up in a chain.",
    defaults: { values: [15, 11, 27, 8, 12, 22, 4, 19], target: 7 },
    record: ({ values, target = 7 }) =>
      recordTrace(hashChaining, { keys: values, size: target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      probes: { max: pairs(n), formula: "O(1) average, n(n−1)/2 if all collide" },
    }),
  },
  {
    meta: hashProbing.meta,
    kind: "hash",
    summary: "Keys that collide take the next free slot, so clusters form and grow.",
    defaults: { values: [15, 11, 27, 8, 12, 22, 4], target: 10 },
    record: ({ values, target = 10 }) =>
      recordTrace(hashProbing, { keys: values, size: target }).toTrace(),
    bounds: ({ values: { length: n } }) => ({
      probes: { max: pairs(n + 1), formula: "O(1) average, O(n) when clustered" },
    }),
  },
  {
    meta: bfs.meta,
    kind: "graph",
    summary:
      "Explore in rings of distance with a queue: the first time you reach a node is by a shortest route.",
    defaults: { values: [], ops: ["A-B", "A-C", "B-D", "C-D", "C-E", "D-F", "E-F"], start: "A" },
    record: ({ ops = [], start = "A" }) => recordTrace(bfs, { edges: ops, start }).toTrace(),
    bounds: ({ ops = [] }) => ({
      visits: { max: Math.min(10, ops.length + 1), formula: "V, each node once" },
    }),
  },
  {
    meta: dfs.meta,
    kind: "graph",
    summary: "Go as deep as you can before backing up; the call stack remembers the way back.",
    defaults: { values: [], ops: ["A-B", "A-C", "B-D", "C-D", "C-E", "D-F", "E-F"], start: "A" },
    record: ({ ops = [], start = "A" }) => recordTrace(dfs, { edges: ops, start }).toTrace(),
    bounds: ({ ops = [] }) => ({
      visits: { max: Math.min(10, ops.length + 1), formula: "V, each node once" },
    }),
  },
  {
    meta: topoSort.meta,
    kind: "digraph",
    summary: "Order tasks so every arrow points forward; if that is impossible, there is a cycle.",
    defaults: {
      values: [],
      ops: ["101-201", "101-202", "150-202", "201-301", "202-301", "202-310", "301-401", "310-401"],
    },
    record: ({ ops = [] }) => recordTrace(topoSort, { edges: ops, start: "" }).toTrace(),
    bounds: ({ ops = [] }) => ({ steps: { max: 2 * ops.length + 10, formula: "V + E" } }),
  },
  {
    meta: dijkstra.meta,
    kind: "wgraph",
    summary:
      "Settle the closest unsettled node, then see if going through it shortens anything else.",
    defaults: {
      values: [],
      ops: ["A-B:4", "A-C:1", "C-B:2", "B-D:1", "C-D:5", "D-E:3"],
      start: "A",
    },
    record: ({ ops = [], start = "A" }) => recordTrace(dijkstra, { edges: ops, start }).toTrace(),
    bounds: ({ ops = [] }) => ({
      relaxations: { max: 2 * ops.length, formula: "at most 2E (each edge from both ends)" },
    }),
  },
  {
    meta: unionFind.meta,
    kind: "unions",
    summary:
      "Keep groups as trees; joining two groups points one root at the other, and finding flattens the path.",
    defaults: { values: [], ops: ["0-1", "2-3", "4-5", "1-3", "5-6", "3-6", "0-6"] },
    record: ({ ops = [] }) => {
      const unions = ops.map((o) => o.split("-").map(Number) as [number, number]);
      return recordTrace(unionFind, { size: 8, unions }).toTrace();
    },
    bounds: ({ ops = [] }) => ({ finds: { max: 2 * ops.length, formula: "two finds per union" } }),
  },
  {
    meta: gridBfs.meta,
    kind: "grid",
    summary:
      "BFS on a grid: distances spread out in waves from S, and the first wave to touch E gives the shortest path.",
    defaults: { values: [], ops: ["S..#....", ".#.#.##.", ".#...#..", ".####.#.", "......#E"] },
    record: ({ ops = [] }) => recordTrace(gridBfs, { rows: ops }).toTrace(),
    bounds: ({ ops = [] }) => ({ visits: { max: ops.join("").length, formula: "rows × cols" } }),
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
  heap: ["pop", "peek"],
};

const MAX_VALUES: Partial<Record<Kind, number>> = {
  list: 10,
  tree: 15,
  treeTarget: 15,
  treePair: 15,
  listTarget: 10,
  cycle: 10,
  hash: 16,
};
const MIN_VALUES: Partial<Record<Kind, number>> = {
  list: 1,
  tree: 1,
  treeTarget: 1,
  treePair: 2,
  listTarget: 1,
  cycle: 1,
  hash: 1,
};

const NAME = /^[A-Za-z0-9]{1,3}$/;

function parseGraph(kind: Kind, text: string, startText: string): ParseResult {
  const tokens = text
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0)
    return { ok: false, field: "values", error: "Enter some edges, like A-B, B-C." };
  if (tokens.length > 20) return { ok: false, field: "values", error: "Use at most 20 edges." };
  const names = new Set<string>();
  for (const t of tokens) {
    const m = /^([^-:]+)-([^-:]+)(?::(\d+))?$/.exec(t);
    if (!m?.[1] || !m[2] || !NAME.test(m[1]) || !NAME.test(m[2])) {
      return {
        ok: false,
        field: "values",
        error: `"${t}" is not an edge like A-B (names up to 3 letters or digits).`,
      };
    }
    if (m[1] === m[2])
      return {
        ok: false,
        field: "values",
        error: `"${t}" joins a node to itself; use two different nodes.`,
      };
    const weight = m[3] === undefined ? undefined : Number(m[3]);
    if (kind === "wgraph" && (weight === undefined || weight < 1 || weight > 99)) {
      return {
        ok: false,
        field: "values",
        error: `"${t}" needs a weight from 1 to 99, like A-B:4.`,
      };
    }
    if (kind !== "wgraph" && weight !== undefined) {
      return {
        ok: false,
        field: "values",
        error: `"${t}": this algorithm ignores weights; write A-B.`,
      };
    }
    names.add(m[1]);
    names.add(m[2]);
  }
  if (names.size > 10)
    return { ok: false, field: "values", error: `Use at most 10 nodes (you have ${names.size}).` };
  if (kind === "digraph") return { ok: true, input: { values: [], ops: tokens } };
  const start = startText.trim();
  if (!names.has(start)) {
    return {
      ok: false,
      field: "target",
      error: `Start from one of the nodes: ${[...names].sort().join(", ")}.`,
    };
  }
  return { ok: true, input: { values: [], ops: tokens, start } };
}

function parseUnions(text: string): ParseResult {
  const tokens = text.split(/[\s,;]+/).filter(Boolean);
  if (tokens.length === 0 || tokens.length > 12)
    return { ok: false, field: "values", error: "Enter 1 to 12 pairs like 0-1, 2-3." };
  const bad = tokens.find((t) => !/^\d-\d$/.test(t));
  if (bad)
    return { ok: false, field: "values", error: `"${bad}" is not a pair of numbers 0–9 like 0-1.` };
  return { ok: true, input: { values: [], ops: tokens } };
}

function parseGrid(text: string): ParseResult {
  const rows = text
    .split(/[/,\s]+/)
    .map((r) => r.trim())
    .filter(Boolean);
  const width = rows[0]?.length ?? 0;
  if (rows.length < 2 || rows.length > 8 || width < 2 || width > 8) {
    return {
      ok: false,
      field: "values",
      error: "Use 2 to 8 rows of 2 to 8 cells, separated by / or commas.",
    };
  }
  if (rows.some((r) => r.length !== width))
    return { ok: false, field: "values", error: "Every row needs the same number of cells." };
  if (rows.some((r) => !/^[SE#.]+$/.test(r)))
    return { ok: false, field: "values", error: "Use only S, E, # and . in the grid." };
  const all = rows.join("");
  if (all.split("S").length !== 2 || all.split("E").length !== 2) {
    return {
      ok: false,
      field: "values",
      error: "Put exactly one S (start) and one E (end) in the grid.",
    };
  }
  return { ok: true, input: { values: [], ops: rows } };
}

function parseWords(text: string): ParseResult {
  const words = text
    .split(/[\s,;]+/)
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
  if (words.length === 0)
    return { ok: false, field: "values", error: "Enter some words, like: cat, car, ?ca." };
  if (words.length > 10)
    return {
      ok: false,
      field: "values",
      error: `Use at most 10 words (you entered ${words.length}).`,
    };
  const bad = words.find((w) => !/^\??[a-z]{1,8}$/.test(w));
  if (bad)
    return {
      ok: false,
      field: "values",
      error: `"${bad}" is not a word of 1 to 8 letters a–z (a leading ? searches).`,
    };
  return { ok: true, input: { values: [], ops: words } };
}

function parseTwoLists(text: string): ParseResult {
  const halves = text.split("|");
  if (halves.length !== 2)
    return {
      ok: false,
      field: "values",
      error: "Separate the two lists with one |, e.g. 1, 4, 7 | 2, 3, 9.",
    };
  const lists: number[][] = [];
  for (const half of halves) {
    const parts = half.split(/[\s,;]+/).filter(Boolean);
    if (parts.length > 7)
      return { ok: false, field: "values", error: "Use at most 7 numbers per list." };
    const bad = parts.find((x) => !/^-?\d+$/.test(x) || Math.abs(Number(x)) > 999);
    if (bad)
      return {
        ok: false,
        field: "values",
        error: `"${bad}" is not a whole number from -999 to 999.`,
      };
    lists.push(parts.map(Number).sort((x, y) => x - y));
  }
  const [a = [], b = []] = lists;
  return { ok: true, input: { values: [], ops: [...a.map(String), "|", ...b.map(String)] } };
}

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
  if (kind === "words") return parseWords(valuesText);
  if (kind === "graph" || kind === "wgraph" || kind === "digraph")
    return parseGraph(kind, valuesText, targetText);
  if (kind === "unions") return parseUnions(valuesText);
  if (kind === "grid") return parseGrid(valuesText);
  if (kind === "twoLists") return parseTwoLists(valuesText);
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

  const int = (t: string) => (/^-?\d+$/.test(t.trim()) ? Number(t.trim()) : undefined);
  if (kind === "treeTarget" || kind === "listTarget") {
    const target = int(targetText);
    if (target === undefined || Math.abs(target) > 999) {
      return { ok: false, field: "target", error: "Enter a whole number from -999 to 999." };
    }
    return { ok: true, input: { values, target } };
  }
  if (kind === "treePair") {
    const [p, q] = targetText
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((t) => int(t));
    if (new Set(values).size !== values.length) {
      return { ok: false, field: "values", error: "Use distinct values so each node is unique." };
    }
    if (p === undefined || q === undefined || !values.includes(p) || !values.includes(q)) {
      return {
        ok: false,
        field: "target",
        error: "Enter two values from the tree, separated by a comma, e.g. 35, 45.",
      };
    }
    return { ok: true, input: { values, target: p, target2: q } };
  }
  if (kind === "cycle") {
    const target = int(targetText);
    if (target === undefined || target < -1 || target >= values.length) {
      return {
        ok: false,
        field: "target",
        error: `Enter an index from 0 to ${values.length - 1}, or -1 for no cycle.`,
      };
    }
    return { ok: true, input: { values, target } };
  }
  if (kind === "hash") {
    const size = int(targetText);
    if (size === undefined || size < 1 || size > 12) {
      return { ok: false, field: "target", error: "Enter a table size from 1 to 12." };
    }
    return { ok: true, input: { values, target: size } };
  }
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
  if (kind === "graph" || kind === "wgraph" || kind === "digraph") {
    const names = ["A", "B", "C", "D", "E", "F"];
    const edges = new Set<string>();
    names
      .slice(1)
      .forEach((n, i) => edges.add(`${names[Math.floor(rand() * (i + 1))] ?? "A"}-${n}`));
    for (let k = 0; k < 3; k++) {
      const a = Math.floor(rand() * names.length);
      const b = Math.floor(rand() * names.length);
      if (a < b) edges.add(`${names[a]}-${names[b]}`);
    }
    const ops = [...edges].map((e) =>
      kind === "wgraph" ? `${e}:${1 + Math.floor(rand() * 9)}` : e,
    );
    return kind === "digraph" ? { values: [], ops } : { values: [], ops, start: "A" };
  }
  if (kind === "unions") {
    return {
      values: [],
      ops: Array.from({ length: 6 }, () => `${Math.floor(rand() * 8)}-${Math.floor(rand() * 8)}`),
    };
  }
  if (kind === "grid") {
    const rows = Array.from({ length: 5 }, () =>
      Array.from({ length: 7 }, (): string => (rand() < 0.25 ? "#" : ".")),
    );
    (rows[0] ?? [])[0] = "S";
    (rows[4] ?? [])[6] = "E";
    return { values: [], ops: rows.map((r) => r.join("")) };
  }
  const distinct = (count: number) => [
    ...new Set(Array.from({ length: count }, () => 1 + Math.floor(rand() * 99))),
  ];
  if (kind === "words") {
    const bank = ["cat", "car", "cart", "care", "dog", "do", "dot", "tea", "ten", "to"];
    const picked = bank.filter(() => rand() < 0.5).slice(0, 6);
    const words = picked.length ? picked : ["cat", "car"];
    return { values: [], ops: [...words, `?${words[0] ?? "ca"}`, "?ca"] };
  }
  if (kind === "twoLists") {
    const a = distinct(4)
      .sort((x, y) => x - y)
      .map(String);
    const b = distinct(4)
      .sort((x, y) => x - y)
      .map(String);
    return { values: [], ops: [...a, "|", ...b] };
  }
  if (kind === "treeTarget" || kind === "treePair") {
    const values = distinct(9);
    const p = values[Math.floor(rand() * values.length)] ?? 0;
    const q = values[Math.floor(rand() * values.length)] ?? 0;
    return kind === "treePair" ? { values, target: p, target2: q } : { values, target: p };
  }
  if (kind === "listTarget") {
    const values = distinct(6);
    return {
      values,
      target:
        rand() < 0.7
          ? (values[Math.floor(rand() * values.length)] ?? 0)
          : 1 + Math.floor(rand() * 99),
    };
  }
  if (kind === "cycle") {
    const values = distinct(7);
    return { values, target: rand() < 0.7 ? Math.floor(rand() * values.length) : -1 };
  }
  if (kind === "hash") return { values: distinct(8), target: 5 + Math.floor(rand() * 6) };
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
