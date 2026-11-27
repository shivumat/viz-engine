import type {
  Algorithm,
  Highlight,
  SceneEdge,
  SceneNode,
  SceneState,
  StepYield,
} from "@shivumat/viz-core";

type Yield = StepYield<SceneState>;
const hl = (id: string, state: Highlight["state"], label?: string): Highlight => ({
  target: `node.${id}`,
  state,
  ...(label ? { label } : {}),
});

const code = [
  "function insert(root: Node | null, value: number): Node {",
  "  if (!root) return new Node(value);",
  "  if (value < root.value) root.left = insert(root.left, value);",
  "  else root.right = insert(root.right, value);",
  "  return root;",
  "}",
];

interface TreeNode {
  id: string;
  value: number;
  left?: TreeNode;
  right?: TreeNode;
}

/**
 * Tidy layout: x is the in-order rank, y is the depth. Inserting a value shifts the ranks
 * of everything after it, so the whole tree visibly makes room for the new node.
 */
function layout(root: TreeNode | undefined): SceneState {
  const nodes: SceneNode[] = [];
  const edges: SceneEdge[] = [];
  let rank = 0;
  const walk = (n: TreeNode | undefined, depth: number, parent?: TreeNode) => {
    if (!n) return;
    walk(n.left, depth + 1, n);
    nodes.push({ id: n.id, label: String(n.value), x: rank++, y: depth * 1.25, shape: "circle" });
    if (parent) edges.push({ id: `edge.${n.id}`, from: parent.id, to: n.id });
    walk(n.right, depth + 1, n);
  };
  walk(root, 0);
  const inOrder = nodes.map((n) => n.label).join(", ");
  return {
    nodes,
    edges,
    alt: root
      ? `Binary search tree with ${nodes.length} nodes; in order: ${inOrder}.`
      : "Empty tree.",
  };
}

/** Insert values one by one into a binary search tree: walk down by comparison, then attach. */
export const bstInsert: Algorithm<number[], SceneState> = {
  meta: {
    id: "bst-insert",
    topic: "trees",
    title: "Binary search tree: insert",
    complexity: { time: "O(h) per insert (O(log n) balanced, O(n) worst)", space: "O(n)" },
    code: { language: "ts", lines: code },
  },
  *run(values): Generator<Yield, void, undefined> {
    let root: TreeNode | undefined;
    let comparisons = 0;
    let made = 0;
    yield {
      line: 1,
      narration: `Insert ${values.join(", ")} into an empty binary search tree.`,
      state: layout(root),
      vars: { inserting: null },
      highlights: [],
      counters: { comparisons },
    };

    for (const value of values) {
      const node: TreeNode = { id: `t${made++}`, value };
      if (!root) {
        root = node;
        yield {
          line: 2,
          narration: `The tree is empty, so ${value} becomes the root.`,
          state: layout(root),
          vars: { inserting: value },
          highlights: [hl(node.id, "change", "root")],
          counters: { comparisons },
        };
        continue;
      }
      let at: TreeNode = root;
      for (;;) {
        comparisons++;
        const goLeft = value < at.value;
        yield {
          predict: {
            question: `Inserting ${value}, at the node ${at.value}. Which way?`,
            choices: ["Go left", "Go right"],
            answer: goLeft ? 0 : 1,
            explanation: goLeft
              ? `${value} < ${at.value}: smaller values live in the left subtree.`
              : `${value} ≥ ${at.value}: equal or larger values live in the right subtree.`,
          },
          line: goLeft ? 3 : 4,
          narration: `${value} ${goLeft ? "<" : "≥"} ${at.value}, so go ${goLeft ? "left" : "right"}.`,
          state: layout(root),
          vars: { inserting: value, at: at.value },
          highlights: [hl(at.id, "compare", "at")],
          counters: { comparisons },
        };
        const child = goLeft ? at.left : at.right;
        if (child) {
          at = child;
          continue;
        }
        if (goLeft) at.left = node;
        else at.right = node;
        yield {
          line: 2,
          narration: `The ${goLeft ? "left" : "right"} spot under ${at.value} is empty: attach ${value} there.`,
          state: layout(root),
          vars: { inserting: value, at: at.value },
          highlights: [hl(node.id, "change", "new"), hl(at.id, "active")],
          counters: { comparisons },
        };
        break;
      }
    }

    const final = layout(root);
    yield {
      line: 5,
      narration: `All values inserted. Reading the tree left to right gives them in order: ${final.nodes.map((n) => n.label).join(", ")}.`,
      state: final,
      vars: { inserting: null },
      highlights: final.nodes.map((n) => hl(n.id, "done")),
      counters: { comparisons },
    };
  },
};
