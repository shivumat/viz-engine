import type { Highlight, SceneEdge, SceneNode, SceneState } from "@shivumat/viz-core";

/** A highlight on a scene node. */
export const hl = (id: string, state: Highlight["state"], label?: string): Highlight => ({
  target: `node.${id}`,
  state,
  ...(label ? { label } : {}),
});

/** A text-only caption for a row or column. */
export const caption = (id: string, label: string, x: number, y: number): SceneNode => ({
  id: `cap-${id}`,
  label,
  x,
  y,
  shape: "label",
});

export interface BinNode {
  id: string;
  value: number;
  left?: BinNode | undefined;
  right?: BinNode | undefined;
}

/** Tidy binary-tree layout: x = in-order rank, y = depth. */
export function binaryTreeScene(root: BinNode | undefined, alt?: string): SceneState {
  const nodes: SceneNode[] = [];
  const edges: SceneEdge[] = [];
  let rank = 0;
  const walk = (n: BinNode | undefined, depth: number, parent?: BinNode) => {
    if (!n) return;
    walk(n.left, depth + 1, n);
    nodes.push({ id: n.id, label: String(n.value), x: rank++, y: depth * 1.25, shape: "circle" });
    if (parent) edges.push({ id: `edge.${n.id}`, from: parent.id, to: n.id });
    walk(n.right, depth + 1, n);
  };
  walk(root, 0);
  return {
    nodes,
    edges,
    alt:
      alt ??
      (root
        ? `Tree with ${nodes.length} nodes; in order: ${nodes.map((n) => n.label).join(", ")}.`
        : "Empty tree."),
  };
}

/** Builds a binary search tree from values (no steps); ids are t0, t1, ... in insertion order. */
export function buildBst(values: readonly number[]): BinNode | undefined {
  let root: BinNode | undefined;
  values.forEach((value, k) => {
    const node: BinNode = { id: `t${k}`, value };
    if (!root) {
      root = node;
      return;
    }
    let at = root;
    for (;;) {
      if (value < at.value) {
        if (at.left) at = at.left;
        else {
          at.left = node;
          return;
        }
      } else if (at.right) at = at.right;
      else {
        at.right = node;
        return;
      }
    }
  });
  return root;
}

/** Position of slot i of a complete binary tree with `levels` levels, as in a heap. */
export function heapSlot(i: number, levels: number): { x: number; y: number } {
  const depth = Math.floor(Math.log2(i + 1));
  const first = 2 ** depth - 1;
  const width = 2 ** Math.max(0, levels - 1);
  const span = width / 2 ** depth;
  return { x: (i - first) * span + span / 2 - 0.5, y: depth * 1.2 };
}
