import type {
  Algorithm,
  Highlight,
  SceneEdge,
  SceneNode,
  SceneState,
  StepYield,
} from "@shivumat/viz-core";
import { hl } from "../structures/common.js";

type Yield = StepYield<SceneState>;

/** A node of a recursion tree, built before any step is yielded so positions never jump. */
export interface CallNode {
  id: string;
  label: string;
  /** Text on the edge from the parent (the choice that led here). */
  via?: string;
  children: CallNode[];
}

/** Tidy layout: leaves take consecutive columns, parents sit over the middle of their children. */
export function layoutCalls(root: CallNode, dy = 1.2): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  let leaf = 0;
  const walk = (n: CallNode, depth: number): number => {
    if (n.children.length === 0) {
      const x = leaf++;
      pos.set(n.id, { x, y: depth * dy });
      return x;
    }
    const xs = n.children.map((c) => walk(c, depth + 1));
    const x = ((xs[0] ?? 0) + (xs.at(-1) ?? 0)) / 2;
    pos.set(n.id, { x, y: depth * dy });
    return x;
  };
  walk(root, 0);
  return pos;
}

/** Draws the part of a recursion tree visited so far. */
export function callScene(
  root: CallNode,
  shown: ReadonlySet<string>,
  pos: Map<string, { x: number; y: number }>,
  labels: ReadonlyMap<string, string>,
  alt: string,
): SceneState {
  const nodes: SceneNode[] = [];
  const edges: SceneEdge[] = [];
  const walk = (n: CallNode, parent?: CallNode) => {
    if (!shown.has(n.id)) return;
    const p = pos.get(n.id) ?? { x: 0, y: 0 };
    nodes.push({ id: n.id, label: labels.get(n.id) ?? n.label, x: p.x, y: p.y, w: 0.92 });
    if (parent) {
      edges.push({
        id: `e-${n.id}`,
        from: parent.id,
        to: n.id,
        ...(n.via ? { label: n.via } : {}),
      });
    }
    n.children.forEach((c) => walk(c, n));
  };
  walk(root);
  return { nodes, edges, alt };
}

/**
 * One frame of the call stack at a step (D47 phase 3c): which call it is, and what it is doing.
 * `key` is unique per call, so a frame that returns and a new call at the same depth differ.
 */
export interface StackFrame {
  [k: string]: string;
  key: string;
  name: string;
  doing: string;
}

/** A step's action carrying the stack it ran under, bottom (the first call) first. */
export const onStack = (verb: string, target: string, stack: StackFrame[]) => ({
  verb,
  targets: target ? [target] : [],
  detail: { stack, depth: stack.length },
});

/** The frames of a recursion-tree path: each ancestor is busy with the branch the path took. */
export function framesOf(
  path: readonly CallNode[],
  here: CallNode,
  name: (depth: number, node: CallNode) => string,
  busy: (child: CallNode, depth: number) => string,
  now: string,
): StackFrame[] {
  const all = [...path, here];
  return all.map((n, d) => ({
    key: n.id,
    name: name(d, n),
    doing: d === all.length - 1 ? now : busy(all[d + 1] as CallNode, d),
  }));
}

const show = (xs: readonly number[]) => (xs.length ? xs.join(",") : "∅");

const subsetsCode = [
  "function subsets(nums: number[]) {",
  "  const out: number[][] = [], cur: number[] = [];",
  "  const go = (i: number) => {",
  "    if (i === nums.length) { out.push([...cur]); return; }",
  "    cur.push(nums[i]); go(i + 1); cur.pop();  // take nums[i]",
  "    go(i + 1);                                // skip nums[i]",
  "  };",
  "  go(0);",
  "  return out;",
  "}",
];

/** Every subset by include/skip decisions: a binary recursion tree whose leaves are the answers. */
export const subsets: Algorithm<number[], SceneState> = {
  meta: {
    id: "subsets",
    topic: "backtracking",
    title: "Subsets (include or skip)",
    complexity: { time: "O(n · 2ⁿ)", space: "O(n) recursion depth" },
    code: { language: "ts", lines: subsetsCode },
  },
  *run(nums): Generator<Yield, void, undefined> {
    const build = (i: number, cur: number[], id: string, via?: string): CallNode => ({
      id,
      label: show(cur),
      ...(via ? { via } : {}),
      children:
        i === nums.length
          ? []
          : [
              build(i + 1, [...cur, nums[i] ?? 0], `${id}1`, `+${nums[i]}`),
              build(i + 1, cur, `${id}0`, "skip"),
            ],
    });
    const root = build(0, [], "s");
    const pos = layoutCalls(root);
    const shown = new Set<string>();
    const found: string[] = [];
    const out: string[] = [];
    let calls = 0;
    const scene = () =>
      callScene(
        root,
        shown,
        pos,
        new Map(),
        `Decision tree for ${show(nums)}: ${shown.size} calls so far; subsets found: ${out.join(" | ") || "none"}.`,
      );
    const go = function* (n: CallNode, depth: number, nodes: CallNode[]): Generator<Yield> {
      shown.add(n.id);
      calls++;
      const path = nodes.map((x) => x.id);
      const trail = path.map((id) => hl(id, "evidence"));
      const stack = (now: string) =>
        framesOf(
          nodes,
          n,
          (d) => `go(${d})`,
          (child, d) => `${child.via === "skip" ? "skip" : "take"} ${nums[d] ?? ""}`,
          now,
        );
      if (n.children.length === 0) {
        found.push(n.id);
        out.push(n.label);
        yield {
          line: 4,
          narration: `All ${nums.length} choices made: record ${n.label === "∅" ? "the empty set" : `{${n.label}}`}.`,
          state: scene(),
          vars: { i: depth, cur: n.label, found: out.length },
          highlights: [...trail, ...found.map((id) => hl(id, "done")), hl(n.id, "change", "add")],
          counters: { calls },
          action: onStack(
            "record",
            `node.${n.id}`,
            stack(`record {${n.label === "∅" ? "" : n.label}}`),
          ),
        };
        return;
      }
      yield {
        line: depth === 0 ? 8 : 5,
        narration:
          depth === 0
            ? `Start with nothing chosen. At each level decide: take ${nums[0]} or skip it?`
            : `So far {${n.label === "∅" ? "" : n.label}}. Next decide about ${nums[depth]}.`,
        state: scene(),
        vars: { i: depth, cur: n.label, found: out.length },
        highlights: [...trail, ...found.map((id) => hl(id, "done")), hl(n.id, "active")],
        counters: { calls },
        action: onStack("call", `node.${n.id}`, stack(`cur = {${n.label === "∅" ? "" : n.label}}`)),
      };
      const [take, skip] = n.children;
      if (take) yield* go(take, depth + 1, [...nodes, n]);
      if (skip) yield* go(skip, depth + 1, [...nodes, n]);
    };
    yield* go(root, 0, []);
    yield {
      line: 9,
      narration: `Done: ${out.length} subsets, one per leaf: ${out.join(" | ")}.`,
      state: scene(),
      vars: { found: out.length },
      highlights: found.map((id) => hl(id, "done")),
      counters: { calls },
      action: onStack("finish", "", []),
    };
  },
};

const permCode = [
  "function permute(nums: number[]) {",
  "  const out: number[][] = [], cur: number[] = [], used = nums.map(() => false);",
  "  const go = () => {",
  "    if (cur.length === nums.length) { out.push([...cur]); return; }",
  "    for (let i = 0; i < nums.length; i++) {",
  "      if (used[i]) continue;",
  "      used[i] = true; cur.push(nums[i]);",
  "      go();",
  "      used[i] = false; cur.pop();  // undo the choice",
  "    }",
  "  };",
  "  go();",
  "  return out;",
  "}",
];

/** Every ordering: choose an unused value at each level, then undo the choice and try the next. */
export const permutations: Algorithm<number[], SceneState> = {
  meta: {
    id: "permutations",
    topic: "backtracking",
    title: "Permutations (choose, explore, undo)",
    complexity: { time: "O(n · n!)", space: "O(n) recursion depth" },
    code: { language: "ts", lines: permCode },
  },
  *run(nums): Generator<Yield, void, undefined> {
    const build = (used: number[], id: string, via?: string): CallNode => ({
      id,
      label: show(used.map((i) => nums[i] ?? 0)),
      ...(via ? { via } : {}),
      children: nums.flatMap((v, i) =>
        used.includes(i) ? [] : [build([...used, i], `${id}${i}`, `+${v}`)],
      ),
    });
    const root = build([], "p");
    const pos = layoutCalls(root);
    const shown = new Set<string>();
    const found: string[] = [];
    const out: string[] = [];
    let calls = 0;
    const scene = () =>
      callScene(
        root,
        shown,
        pos,
        new Map(),
        `Choice tree for ${show(nums)}: ${shown.size} calls so far; orderings found: ${out.join(" | ") || "none"}.`,
      );
    const go = function* (n: CallNode, nodes: CallNode[]): Generator<Yield> {
      shown.add(n.id);
      calls++;
      const path = nodes.map((x) => x.id);
      const trail = path.map((id) => hl(id, "evidence"));
      const depth = path.length;
      const stack = (now: string) =>
        framesOf(
          nodes,
          n,
          () => "go()",
          (child) => `try ${child.via?.slice(1) ?? ""}`,
          now,
        );
      if (n.children.length === 0) {
        found.push(n.id);
        out.push(n.label);
        yield {
          line: 4,
          narration: `Every value is used: record ${n.label}. Back up and undo the last choice.`,
          state: scene(),
          vars: { cur: n.label, found: out.length },
          highlights: [...trail, ...found.map((id) => hl(id, "done")), hl(n.id, "change", "add")],
          counters: { calls },
          action: onStack("record", `node.${n.id}`, stack(`record ${n.label}`)),
        };
        return;
      }
      const left = n.children.map((c) => c.via?.slice(1)).join(", ");
      yield {
        line: depth === 0 ? 12 : 7,
        narration:
          depth === 0
            ? `Nothing chosen yet. Try each of ${left} first.`
            : `Chosen ${n.label}. Values still free: ${left}.`,
        state: scene(),
        vars: { cur: depth === 0 ? "" : n.label, found: out.length },
        highlights: [...trail, ...found.map((id) => hl(id, "done")), hl(n.id, "active")],
        counters: { calls },
        action: onStack("call", `node.${n.id}`, stack(`cur = [${depth === 0 ? "" : n.label}]`)),
      };
      for (const c of n.children) yield* go(c, [...nodes, n]);
    };
    yield* go(root, []);
    yield {
      line: 13,
      narration: `Done: ${out.length} orderings.`,
      state: scene(),
      vars: { found: out.length },
      highlights: found.map((id) => hl(id, "done")),
      counters: { calls },
      action: onStack("finish", "", []),
    };
  },
};

const queensCode = [
  "function solveNQueens(n: number) {",
  "  const cols: number[] = [];  // cols[r] = column of the queen in row r",
  "  const safe = (r: number, c: number) =>",
  "    cols.every((qc, qr) => qc !== c && Math.abs(qc - c) !== r - qr);",
  "  const place = (r: number): boolean => {",
  "    if (r === n) return true;",
  "    for (let c = 0; c < n; c++) {",
  "      if (!safe(r, c)) continue;",
  "      cols.push(c);",
  "      if (place(r + 1)) return true;",
  "      cols.pop();  // backtrack",
  "    }",
  "    return false;",
  "  };",
  "  return place(0) ? cols : null;",
  "}",
];

/** N-Queens, first solution: place row by row; when a row has no safe square, take back the queen above. */
export const nQueens: Algorithm<number, SceneState> = {
  meta: {
    id: "n-queens",
    topic: "backtracking",
    title: "N-Queens",
    complexity: { time: "O(n!) in the worst case", space: "O(n)" },
    code: { language: "ts", lines: queensCode },
  },
  *run(n): Generator<Yield, void, undefined> {
    const cols: number[] = [];
    let tries = 0;
    let backtracks = 0;
    const cell = (r: number, c: number) => `q${r}-${c}`;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          nodes.push({ id: cell(r, c), label: cols[r] === c ? "Q" : "", x: c * 0.85, y: r * 0.85 });
        }
      }
      return {
        nodes,
        edges: [],
        alt: `${n} by ${n} board. Queens at ${
          cols.length
            ? cols.map((c, r) => `row ${r + 1} column ${c + 1}`).join(", ")
            : "nowhere yet"
        }.`,
      };
    };
    const queens = (): Highlight[] => cols.map((c, r) => hl(cell(r, c), "done"));
    const counters = () => ({ tries, backtracks });
    yield {
      line: 5,
      narration: `Place ${n} queens so that no two share a row, column or diagonal. One queen per row, top to bottom.`,
      state: scene(),
      vars: { row: 0 },
      highlights: [],
      counters: counters(),
    };
    // The live place(r) calls, bottom first; each knows what it is doing right now.
    let callNo = 0;
    const frames: StackFrame[] = [];
    const doing = (r: number, what: string) => {
      const f = frames[r];
      if (f) f.doing = what;
      return frames.map((x) => ({ ...x }));
    };
    const attacker = (r: number, c: number) =>
      cols.findIndex((qc, qr) => qc === c || Math.abs(qc - c) === r - qr);
    const place = function* (r: number): Generator<Yield, boolean> {
      if (r === n) return true;
      frames.push({ key: `r${r}#${callNo++}`, name: `place(${r + 1})`, doing: "" });
      for (let c = 0; c < n; c++) {
        tries++;
        const by = attacker(r, c);
        if (by >= 0) {
          const qc = cols[by] ?? 0;
          yield {
            line: 8,
            narration: `Row ${r + 1}, column ${c + 1} is attacked by the queen in row ${by + 1} (${qc === c ? "same column" : "same diagonal"}).`,
            state: scene(),
            vars: { row: r + 1, col: c + 1 },
            highlights: [...queens(), hl(cell(by, qc), "compare"), hl(cell(r, c), "fail", "×")],
            counters: counters(),
            action: onStack("try", `node.${cell(r, c)}`, doing(r, `col ${c + 1} attacked`)),
          };
          continue;
        }
        cols.push(c);
        yield {
          line: 9,
          narration: `Row ${r + 1}, column ${c + 1} is safe: place a queen and move to the next row.`,
          state: scene(),
          vars: { row: r + 1, col: c + 1 },
          highlights: [...queens(), hl(cell(r, c), "change")],
          counters: counters(),
          action: onStack("place", `node.${cell(r, c)}`, doing(r, `queen at col ${c + 1}`)),
        };
        if (yield* place(r + 1)) return true;
        frames.length = r + 1; // place(r + 1) returned false: its frame is gone
        cols.pop();
        backtracks++;
        yield {
          line: 11,
          narration: `Row ${r + 2} has no safe square. Take back the queen in row ${r + 1} and try further right.`,
          state: scene(),
          vars: { row: r + 1, col: c + 1 },
          highlights: [...queens(), hl(cell(r, c), "fail", "undo")],
          counters: counters(),
          action: onStack("undo", `node.${cell(r, c)}`, doing(r, `undo col ${c + 1}`)),
        };
      }
      frames.pop();
      return false;
    };
    const solved = yield* place(0);
    yield {
      line: 15,
      narration: solved
        ? `Solved: columns ${cols.map((c) => c + 1).join(", ")}, after ${backtracks} take-back${backtracks === 1 ? "" : "s"}.`
        : `No way to place ${n} queens.`,
      state: scene(),
      vars: { solution: solved ? cols.map((c) => c + 1).join(",") : "none" },
      highlights: queens(),
      counters: counters(),
      action: onStack("finish", "", []),
    };
  },
};
