/**
 * The recursion tree of a divide-and-conquer sort, step by step (D47 phase 3), derived from the
 * step actions alone.
 * - Merge sort: `split` opens two halves one layer down, `merge` makes the range the target, each
 *   `write` fills one of its slots, and a full range is sorted while its halves are spent.
 * - Quicksort: `partition` works a range around its pivot; when the pivot lands (a `swap` that
 *   settles it, or a `settle` during a partition) the non-empty sides drop one layer down; a range
 *   is sorted once its pivot is placed and both sides are sorted.
 *
 * Pure and computed once per trace: entry k is the tree after step k's action.
 */
import type { StepAction } from "@shivumat/viz-core";

export type RangeStatus =
  /** Exists, not worked on yet. */
  | "open"
  /** Split into two halves that are being sorted below. */
  | "split"
  /** Being filled by a merge. */
  | "merging"
  /** A half whose values are flowing up into its parent's merge. */
  | "feeding"
  /** Being partitioned around its pivot (quicksort). */
  | "partitioning"
  /** Holds its values in order. */
  | "sorted"
  /** A half whose values have all gone up. */
  | "spent";

export interface RangeNode {
  lo: number;
  hi: number;
  depth: number;
  /** `"lo-hi"` of the parent range; null for the whole array. */
  parent: string | null;
  status: RangeStatus;
  /** Slots filled so far by this range's merge. */
  written: number;
  /** Quicksort: the pivot's slot (at `hi` while partitioning, its final slot once placed). */
  pivot?: number | undefined;
}

const slotOf = (target: string | undefined): number | undefined => {
  const m = /^array\[(\d+)\]$/.exec(target ?? "");
  return m ? Number(m[1]) : undefined;
};
const key = (lo: number, hi: number) => `${lo}-${hi}`;

export function recursionLayouts(
  actions: readonly (StepAction | undefined)[],
  n: number,
): RangeNode[][] {
  const nodes = new Map<string, RangeNode>();
  if (n > 0)
    nodes.set(key(0, n - 1), {
      lo: 0,
      hi: n - 1,
      depth: 0,
      parent: null,
      status: n === 1 ? "sorted" : "open",
      written: 0,
    });
  let merging: RangeNode | undefined;
  const out: RangeNode[][] = [];
  const snapshot = () =>
    [...nodes.values()].map((r) => ({ ...r })).sort((a, b) => a.depth - b.depth || a.lo - b.lo);
  const children = (r: RangeNode) =>
    [...nodes.values()].filter((c) => c.parent === key(r.lo, r.hi));

  let partitioning: RangeNode | undefined;
  /** A range whose pivot is placed is sorted once every side is: check upwards. */
  const settleUp = (r: RangeNode | undefined) => {
    for (let node = r; node; node = node.parent ? nodes.get(node.parent) : undefined) {
      if (node.status !== "split" || node.pivot === undefined) return;
      if (!children(node).every((c) => c.status === "sorted")) return;
      node.status = "sorted";
    }
  };
  const placePivot = (p: number) => {
    const node = partitioning;
    if (!node) return;
    partitioning = undefined;
    node.status = "split";
    node.pivot = p;
    for (const [a, b] of [
      [node.lo, p - 1],
      [p + 1, node.hi],
    ] as const) {
      if (a > b) continue;
      // Even a one-value side stays open until its own step says it is in place.
      nodes.set(key(a, b), {
        lo: a,
        hi: b,
        depth: node.depth + 1,
        parent: key(node.lo, node.hi),
        status: "open",
        written: 0,
      });
    }
    settleUp(node);
  };

  for (const action of actions) {
    const [lo, hi] = (action?.targets ?? []).map(slotOf);
    switch (action?.verb) {
      case "partition": {
        const node = lo !== undefined && hi !== undefined ? nodes.get(key(lo, hi)) : undefined;
        if (!node) break;
        node.status = "partitioning";
        node.pivot = node.hi;
        partitioning = node;
        break;
      }
      case "swap": {
        const settles = action.detail?.settles;
        if (typeof settles === "number" && partitioning) placePivot(settles);
        break;
      }
      case "settle": {
        if (lo === undefined) break;
        if (partitioning && lo >= partitioning.lo && lo <= partitioning.hi) {
          placePivot(lo);
          break;
        }
        const single = nodes.get(key(lo, lo));
        if (single) {
          single.status = "sorted";
          settleUp(single.parent ? nodes.get(single.parent) : undefined);
        }
        break;
      }
      case "split": {
        const node = lo !== undefined && hi !== undefined ? nodes.get(key(lo, hi)) : undefined;
        const mid = action.detail?.mid;
        if (!node || typeof mid !== "number") break;
        node.status = "split";
        for (const [a, b] of [
          [node.lo, mid],
          [mid + 1, node.hi],
        ] as const) {
          nodes.set(key(a, b), {
            lo: a,
            hi: b,
            depth: node.depth + 1,
            parent: key(node.lo, node.hi),
            status: a === b ? "sorted" : "open",
            written: 0,
          });
        }
        break;
      }
      case "merge": {
        const node = lo !== undefined && hi !== undefined ? nodes.get(key(lo, hi)) : undefined;
        if (!node) break;
        node.status = "merging";
        node.written = 0;
        for (const c of children(node)) c.status = "feeding";
        merging = node;
        break;
      }
      case "write": {
        if (!merging) break;
        merging.written += 1;
        if (merging.written === merging.hi - merging.lo + 1) {
          merging.status = "sorted";
          for (const c of children(merging)) c.status = "spent";
          merging = undefined;
        }
        break;
      }
      case "finish": {
        const root = n > 0 ? nodes.get(key(0, n - 1)) : undefined;
        if (root) root.status = "sorted";
        break;
      }
      default:
        break;
    }
    out.push(snapshot());
  }
  return out;
}
