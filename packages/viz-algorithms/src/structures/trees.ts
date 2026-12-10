import type {
  Algorithm,
  Highlight,
  SceneEdge,
  SceneNode,
  SceneState,
  StepYield,
} from "@shivumat/viz-core";
import { binaryTreeScene, buildBst, caption, hl, type BinNode } from "./common.js";

type Yield = StepYield<SceneState>;

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type TreeTargetInput = { values: number[]; target: number };
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type TreePairInput = { values: number[]; p: number; q: number };

export type TraversalOrder = "in-order" | "pre-order" | "post-order" | "level-order";

const traversalCode: Record<TraversalOrder, string[]> = {
  "in-order": [
    "function inorder(n: Node | null) {",
    "  if (!n) return;",
    "  inorder(n.left);",
    "  visit(n);",
    "  inorder(n.right);",
    "}",
  ],
  "pre-order": [
    "function preorder(n: Node | null) {",
    "  if (!n) return;",
    "  visit(n);",
    "  preorder(n.left);",
    "  preorder(n.right);",
    "}",
  ],
  "post-order": [
    "function postorder(n: Node | null) {",
    "  if (!n) return;",
    "  postorder(n.left);",
    "  postorder(n.right);",
    "  visit(n);",
    "}",
  ],
  "level-order": [
    "function levelOrder(root: Node) {",
    "  const queue = [root];",
    "  while (queue.length) {",
    "    const n = queue.shift()!;",
    "    visit(n);",
    "    if (n.left) queue.push(n.left);",
    "    if (n.right) queue.push(n.right);",
    "  }",
    "}",
  ],
};

const visitLine: Record<TraversalOrder, number> = {
  "in-order": 4,
  "pre-order": 3,
  "post-order": 5,
  "level-order": 5,
};

/** One traversal of a binary search tree built from the values; visited values collect in a row below. */
export function traversal(order: TraversalOrder): Algorithm<number[], SceneState> {
  return {
    meta: {
      id: `${order}-traversal`,
      topic: "trees",
      title: `${order[0]?.toUpperCase()}${order.slice(1)} traversal`,
      complexity: {
        time: "O(n)",
        space: order === "level-order" ? "O(width) for the queue" : "O(height) for the recursion",
      },
      code: { language: "ts", lines: traversalCode[order] },
    },
    *run(values): Generator<Yield, void, undefined> {
      const root = buildBst(values);
      const visited: BinNode[] = [];
      let visits = 0;
      const tree = binaryTreeScene(root);
      const outY = Math.max(0, ...tree.nodes.map((n) => n.y)) + 1.6;
      const scene = (): SceneState => ({
        nodes: [
          ...tree.nodes,
          caption("out", "visited", -1.2, outY),
          ...visited.map((n, k): SceneNode => ({
            id: `out-${n.id}`,
            label: String(n.value),
            x: k,
            y: outY,
          })),
        ],
        edges: tree.edges,
        alt: `${tree.alt} Visited so far: ${visited.map((n) => n.value).join(", ") || "none"}.`,
      });
      const visitedMarks = (): Highlight[] => visited.map((n) => hl(n.id, "done"));

      yield {
        line: 1,
        narration: `The tree built from ${values.join(", ")}. Visit every node ${order}.`,
        state: scene(),
        vars: { visited: 0 },
        highlights: [],
        counters: { visits },
      };
      const visit = function* (n: BinNode): Generator<Yield, void, undefined> {
        visited.push(n);
        visits++;
        yield {
          line: visitLine[order],
          narration: `Visit ${n.value}.`,
          state: scene(),
          vars: { visiting: n.value, visited: visits },
          highlights: [
            ...visitedMarks().filter((h) => h.target !== `node.${n.id}`),
            hl(n.id, "change", "visit"),
            hl(`out-${n.id}`, "change"),
          ],
          counters: { visits },
        };
      };
      if (order === "level-order") {
        const queue: BinNode[] = root ? [root] : [];
        while (queue.length) {
          const n = queue.shift();
          if (!n) break;
          yield* visit(n);
          if (n.left) queue.push(n.left);
          if (n.right) queue.push(n.right);
          if (queue.length) {
            yield {
              line: 6,
              narration: `Queue the children; next in line: ${queue.map((q) => q.value).join(", ")}.`,
              state: scene(),
              vars: { visiting: n.value, queue: queue.map((q) => q.value).join(", ") },
              highlights: [
                ...visitedMarks(),
                ...queue.map((q, i) => hl(q.id, "compare", i === 0 ? "next" : undefined)),
              ],
              counters: { visits },
            };
          }
        }
      } else {
        const walk = function* (
          n: BinNode | undefined,
          depth: number,
        ): Generator<Yield, void, undefined> {
          if (!n) return;
          yield {
            line: 1,
            narration: `Arrive at ${n.value}.`,
            state: scene(),
            vars: { at: n.value, depth },
            highlights: [...visitedMarks(), hl(n.id, "active", "at")],
            counters: { visits },
          };
          if (order === "pre-order") yield* visit(n);
          yield* walk(n.left, depth + 1);
          if (order === "in-order") yield* visit(n);
          yield* walk(n.right, depth + 1);
          if (order === "post-order") yield* visit(n);
        };
        yield* walk(root, 0);
      }
      yield {
        line: traversalCode[order].length,
        narration: `${order[0]?.toUpperCase()}${order.slice(1)}: ${visited.map((n) => n.value).join(", ")}.`,
        state: scene(),
        vars: { visited: visits },
        highlights: visitedMarks(),
        counters: { visits },
      };
    },
  };
}

const deleteCode = [
  "function remove(n: Node | null, key: number): Node | null {",
  "  if (!n) return null;",
  "  if (key < n.value) { n.left = remove(n.left, key); return n; }",
  "  if (key > n.value) { n.right = remove(n.right, key); return n; }",
  "  if (!n.left) return n.right;",
  "  if (!n.right) return n.left;",
  "  let s = n.right; while (s.left) s = s.left;",
  "  n.value = s.value;",
  "  n.right = remove(n.right, s.value);",
  "  return n;",
  "}",
];

/** BST delete, all three cases: a leaf, one child (splice it out), two children (copy the successor). */
export const bstDelete: Algorithm<TreeTargetInput, SceneState> = {
  meta: {
    id: "bst-delete",
    topic: "trees",
    title: "Binary search tree: delete",
    complexity: { time: "O(h)", space: "O(h)" },
    code: { language: "ts", lines: deleteCode },
  },
  *run({ values, target }): Generator<Yield, void, undefined> {
    let root = buildBst(values);
    let comparisons = 0;
    const scene = () => binaryTreeScene(root);
    yield {
      line: 1,
      narration: `Delete ${target} from the tree built from ${values.join(", ")}.`,
      state: scene(),
      vars: { key: target },
      highlights: [],
      counters: { comparisons },
    };

    let parent: BinNode | undefined;
    let at = root;
    while (at && at.value !== target) {
      comparisons++;
      const left = target < at.value;
      yield {
        line: left ? 3 : 4,
        narration: `${target} ${left ? "<" : ">"} ${at.value}: go ${left ? "left" : "right"}.`,
        state: scene(),
        vars: { key: target, at: at.value },
        highlights: [hl(at.id, "compare", "at")],
        counters: { comparisons },
      };
      parent = at;
      at = left ? at.left : at.right;
    }
    if (!at) {
      yield {
        line: 2,
        narration: `${target} is not in the tree: nothing to delete.`,
        state: scene(),
        vars: { key: target },
        highlights: [],
        counters: { comparisons },
      };
      return;
    }
    comparisons++;
    const found = at;
    const replaceChild = (child: BinNode | undefined) => {
      if (!parent) root = child;
      else if (parent.left === found) parent.left = child;
      else parent.right = child;
    };
    if (!found.left || !found.right) {
      const child = found.left ?? found.right;
      yield {
        line: child ? (found.left ? 6 : 5) : 5,
        narration: child
          ? `Found ${target}. It has one child, ${child.value}: splice ${target} out and connect ${child.value} to its parent.`
          : `Found ${target}. It is a leaf: just remove it.`,
        state: scene(),
        vars: { key: target },
        highlights: [hl(found.id, "fail", "delete"), ...(child ? [hl(child.id, "active")] : [])],
        counters: { comparisons },
      };
      replaceChild(child);
    } else {
      yield {
        line: 7,
        narration: `Found ${target}. It has two children: replace it with its successor, the smallest value in its right subtree.`,
        state: scene(),
        vars: { key: target },
        highlights: [hl(found.id, "fail", "delete")],
        counters: { comparisons },
      };
      let succParent = found;
      let succ = found.right;
      while (succ.left) {
        comparisons++;
        yield {
          line: 7,
          narration: `${succ.value} has a left child: keep going left.`,
          state: scene(),
          vars: { key: target, successor: succ.value },
          highlights: [hl(found.id, "fail", "delete"), hl(succ.id, "compare", "s")],
          counters: { comparisons },
        };
        succParent = succ;
        succ = succ.left;
      }
      yield {
        line: 8,
        narration: `The successor is ${succ.value}. Copy it into ${target}'s place.`,
        state: scene(),
        vars: { key: target, successor: succ.value },
        highlights: [hl(found.id, "fail", "delete"), hl(succ.id, "active", "s")],
        counters: { comparisons },
      };
      found.value = succ.value;
      yield {
        line: 9,
        narration: `Now remove the old ${succ.value} node; it has at most a right child.`,
        state: scene(),
        vars: { key: target, successor: succ.value },
        highlights: [hl(found.id, "change", "copy"), hl(succ.id, "fail", "delete")],
        counters: { comparisons },
      };
      if (succParent === found) succParent.right = succ.right;
      else succParent.left = succ.right;
    }
    const final = scene();
    yield {
      line: 10,
      narration: `Deleted ${target}. In order the tree still reads sorted: ${final.nodes.map((n) => n.label).join(", ")}.`,
      state: final,
      vars: { key: target },
      highlights: final.nodes.map((n) => hl(n.id, "done")),
      counters: { comparisons },
    };
  },
};

const lcaCode = [
  "function lca(n: Node, p: number, q: number): Node {",
  "  while (true) {",
  "    if (p < n.value && q < n.value) n = n.left!;",
  "    else if (p > n.value && q > n.value) n = n.right!;",
  "    else return n;",
  "  }",
  "}",
];

/** Lowest common ancestor in a BST: walk down until p and q stop being on the same side. */
export const bstLca: Algorithm<TreePairInput, SceneState> = {
  meta: {
    id: "lowest-common-ancestor",
    topic: "trees",
    title: "Lowest common ancestor (BST)",
    complexity: { time: "O(h)", space: "O(1)" },
    code: { language: "ts", lines: lcaCode },
  },
  *run({ values, p, q }): Generator<Yield, void, undefined> {
    const root = buildBst(values);
    let comparisons = 0;
    const scene = binaryTreeScene(root);
    const find = (v: number) => scene.nodes.find((n) => n.label === String(v))?.id;
    const ends = (): Highlight[] =>
      [p, q].flatMap((v, i) => {
        const id = find(v);
        return id ? [hl(id, "evidence", i === 0 ? "p" : "q")] : [];
      });
    yield {
      line: 1,
      narration: `Find the lowest common ancestor of ${p} and ${q}.`,
      state: scene,
      vars: { p, q },
      highlights: ends(),
      counters: { comparisons },
    };
    let at = root;
    while (at) {
      comparisons += 2;
      const left = p < at.value && q < at.value;
      const right = p > at.value && q > at.value;
      if (!left && !right) {
        yield {
          line: 5,
          narration: `${p} and ${q} are not on the same side of ${at.value} (or one of them is ${at.value}): ${at.value} is the lowest common ancestor.`,
          state: scene,
          vars: { p, q, at: at.value },
          highlights: [...ends(), hl(at.id, "done", "lca")],
          counters: { comparisons },
        };
        return;
      }
      yield {
        line: left ? 3 : 4,
        narration: `Both are ${left ? "smaller" : "bigger"} than ${at.value}: go ${left ? "left" : "right"}.`,
        state: scene,
        vars: { p, q, at: at.value },
        highlights: [...ends(), hl(at.id, "compare", "at")],
        counters: { comparisons },
      };
      at = left ? at.left : at.right;
    }
  },
};

const trieCode = [
  "class Trie {",
  "  root = new Map<string, Trie>(); end = false;",
  "  insert(w: string) { let n: Trie = this; for (const c of w) n = n.child(c); n.end = true; }",
  "  search(w: string) { let n: Trie | undefined = this; for (const c of w) n = n?.root.get(c); return !!n?.end; }",
  "}",
];

/** Trie insert and search: words that share a prefix share the path for it. `?word` searches. */
export const trie: Algorithm<{ words: string[] }, SceneState> = {
  meta: {
    id: "trie",
    topic: "tries",
    title: "Trie: insert and search",
    complexity: { time: "O(length of the word)", space: "O(total characters)" },
    code: { language: "ts", lines: trieCode },
  },
  *run({ words }): Generator<Yield, void, undefined> {
    interface TrieNode {
      id: string;
      ch: string;
      end: boolean;
      kids: Map<string, TrieNode>;
    }
    const root: TrieNode = { id: "trie-root", ch: "•", end: false, kids: new Map() };
    let steps = 0;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [];
      const edges: SceneEdge[] = [];
      let leafX = 0;
      const place = (n: TrieNode, depth: number): number => {
        const kids = [...n.kids.values()].sort((a, b) => a.ch.localeCompare(b.ch));
        const xs = kids.map((k) => {
          edges.push({ id: `edge.${k.id}`, from: n.id, to: k.id });
          return place(k, depth + 1);
        });
        const x = xs.length ? ((xs[0] ?? 0) + (xs[xs.length - 1] ?? 0)) / 2 : leafX++;
        nodes.push({
          id: n.id,
          label: n.end ? `${n.ch}✓` : n.ch,
          x,
          y: depth * 1.1,
          shape: "circle",
        });
        return x;
      };
      place(root, 0);
      return { nodes, edges, alt: `Trie of ${nodes.length - 1} letters.` };
    };
    yield {
      line: 1,
      narration: "Start with an empty trie: just the root.",
      state: scene(),
      vars: { word: null },
      highlights: [],
      counters: { "letters walked": steps },
    };
    for (const raw of words) {
      const searching = raw.startsWith("?");
      const word = raw.replace(/^\?/, "");
      let n: TrieNode | undefined = root;
      let path = "";
      for (const ch of word) {
        steps++;
        path += ch;
        const next: TrieNode | undefined = n.kids.get(ch);
        if (!next) {
          if (searching) {
            yield {
              line: 4,
              narration: `Search "${word}": no '${ch}' after "${path.slice(0, -1) || "the root"}", so "${word}" is not stored.`,
              state: scene(),
              vars: { word, prefix: path },
              highlights: [hl(n.id, "fail", "stuck")],
              counters: { "letters walked": steps },
            };
            n = undefined;
            break;
          }
          const made: TrieNode = { id: `trie-${path}`, ch, end: false, kids: new Map() };
          n.kids.set(ch, made);
          yield {
            line: 3,
            narration: `Insert "${word}": no '${ch}' yet after "${path.slice(0, -1) || "the root"}", so add it.`,
            state: scene(),
            vars: { word, prefix: path },
            highlights: [hl(made.id, "change", ch)],
            counters: { "letters walked": steps },
          };
          n = made;
        } else {
          yield {
            line: searching ? 4 : 3,
            narration: `${searching ? "Search" : "Insert"} "${word}": '${ch}' already follows "${path.slice(0, -1) || "the root"}"; share it.`,
            state: scene(),
            vars: { word, prefix: path },
            highlights: [hl(next.id, "compare", ch)],
            counters: { "letters walked": steps },
          };
          n = next;
        }
      }
      if (!n) continue;
      if (searching) {
        yield {
          line: 4,
          narration: n.end
            ? `"${word}" is stored: its last letter is marked as a word end.`
            : `"${word}" is only a prefix: the path exists but no word ends there.`,
          state: scene(),
          vars: { word, found: n.end },
          highlights: [hl(n.id, n.end ? "done" : "fail", n.end ? "found" : "prefix")],
          counters: { "letters walked": steps },
        };
      } else {
        n.end = true;
        yield {
          line: 3,
          narration: `Mark the end of "${word}" (✓).`,
          state: scene(),
          vars: { word },
          highlights: [hl(n.id, "done", "end")],
          counters: { "letters walked": steps },
        };
      }
    }
  },
};
