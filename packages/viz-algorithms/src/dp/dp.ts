import type { Algorithm, Highlight, SceneNode, SceneState, StepYield } from "@shivumat/viz-core";
import {
  callScene,
  framesOf,
  layoutCalls,
  onStack,
  type CallNode,
} from "../backtracking/backtracking.js";
import { caption, hl } from "../structures/common.js";

type Yield = StepYield<SceneState>;

const fibValues = (n: number) => {
  const f = [0, 1];
  for (let i = 2; i <= n; i++) f.push((f[i - 1] ?? 0) + (f[i - 2] ?? 0));
  return f;
};

const fibRecCode = [
  "function fib(n: number): number {",
  "  if (n < 2) return n;",
  "  return fib(n - 1) + fib(n - 2);",
  "}",
];

/** Plain recursion: the call tree, with the repeated calls pointed out as they happen. */
export const fibRecursion: Algorithm<number, SceneState> = {
  meta: {
    id: "fibonacci-recursion",
    topic: "dynamic-programming",
    title: "Fibonacci 1: plain recursion",
    complexity: { time: "O(φⁿ) ≈ O(1.6ⁿ)", space: "O(n) recursion depth" },
    code: { language: "ts", lines: fibRecCode },
  },
  *run(n): Generator<Yield, void, undefined> {
    const k = new Map<string, number>();
    const build = (m: number, id: string): CallNode => {
      k.set(id, m);
      return {
        id,
        label: `f(${m})`,
        children: m < 2 ? [] : [build(m - 1, `${id}a`), build(m - 2, `${id}b`)],
      };
    };
    const root = build(n, "f");
    const pos = layoutCalls(root);
    const f = fibValues(n);
    const shown = new Set<string>();
    const labels = new Map<string, string>();
    const doneIds: string[] = [];
    let calls = 0;
    const scene = () =>
      callScene(root, shown, pos, labels, `Call tree for fib(${n}): ${shown.size} calls so far.`);
    const go = function* (node: CallNode, path: CallNode[]): Generator<Yield> {
      shown.add(node.id);
      calls++;
      const m = k.get(node.id) ?? 0;
      const again = doneIds.filter((id) => k.get(id) === m);
      const trail = path.map((x) => hl(x.id, "evidence"));
      const stack = (now: string) =>
        framesOf(
          path,
          node,
          (_d, x) => `fib(${k.get(x.id) ?? 0})`,
          (child) => `waiting for fib(${k.get(child.id) ?? 0})`,
          now,
        );

      const back = doneIds.map((id) => hl(id, "done"));
      yield {
        line: m < 2 ? 2 : 3,
        narration:
          m < 2
            ? `fib(${m}) is a base case: ${m}.`
            : again.length
              ? `fib(${m}) again: it was already worked out ${again.length} time${again.length === 1 ? "" : "s"}, and plain recursion does it all over.`
              : `fib(${m}) needs fib(${m - 1}) and fib(${m - 2}).`,
        state: scene(),
        vars: { n: m, calls },
        highlights: [
          ...trail,
          ...back,
          ...again.map((id) => hl(id, "compare", "same")),
          hl(node.id, m < 2 ? "change" : "active"),
        ],
        counters: { calls },
        action: onStack(
          "call",
          `node.${node.id}`,
          stack(m < 2 ? `base case: ${m}` : `needs fib(${m - 1}) + fib(${m - 2})`),
        ),
      };
      for (const c of node.children) yield* go(c, [...path, node]);
      labels.set(node.id, `f(${m})=${f[m]}`);
      doneIds.push(node.id);
      if (node.children.length) {
        yield {
          line: 3,
          narration: `fib(${m}) = fib(${m - 1}) + fib(${m - 2}) = ${f[m - 1]} + ${f[m - 2]} = ${f[m]}.`,
          state: scene(),
          vars: { n: m, calls },
          highlights: [
            ...trail,
            ...doneIds.map((id) => hl(id, "done")),
            ...node.children.map((c) => hl(c.id, "compare")),
            hl(node.id, "change"),
          ],
          counters: { calls },
          action: onStack(
            "return",
            `node.${node.id}`,
            stack(`${f[m - 1]} + ${f[m - 2]} = ${f[m]}`),
          ),
        };
      }
    };
    yield* go(root, []);
    yield {
      line: 3,
      narration: `fib(${n}) = ${f[n]}, after ${calls} calls for only ${n + 1} different arguments.`,
      state: scene(),
      vars: { answer: f[n] ?? 0, calls },
      highlights: doneIds.map((id) => hl(id, "done")),
      counters: { calls },
      action: onStack("finish", "", []),
    };
  },
};

const fibMemoCode = [
  "function fib(n: number, memo = new Map<number, number>()): number {",
  "  if (n < 2) return n;",
  "  if (memo.has(n)) return memo.get(n)!;",
  "  const v = fib(n - 1, memo) + fib(n - 2, memo);",
  "  memo.set(n, v);",
  "  return v;",
  "}",
];

/** Recursion with a memo: the second time an argument comes up, the answer is looked up. */
export const fibMemo: Algorithm<number, SceneState> = {
  meta: {
    id: "fibonacci-memo",
    topic: "dynamic-programming",
    title: "Fibonacci 2: memoised recursion",
    complexity: { time: "O(n)", space: "O(n)" },
    code: { language: "ts", lines: fibMemoCode },
  },
  *run(n): Generator<Yield, void, undefined> {
    // Build the tree by simulating the memo: a hit is a leaf.
    const k = new Map<string, number>();
    const hitIds = new Set<string>();
    const seen = new Set<number>();
    const build = (m: number, id: string): CallNode => {
      k.set(id, m);
      if (m >= 2 && seen.has(m)) {
        hitIds.add(id);
        return { id, label: `f(${m})`, children: [] };
      }
      const children = m < 2 ? [] : [build(m - 1, `${id}a`), build(m - 2, `${id}b`)];
      if (m >= 2) seen.add(m);
      return { id, label: `f(${m})`, children };
    };
    const root = build(n, "f");
    const pos = layoutCalls(root);
    const depth = Math.max(...[...pos.values()].map((p) => p.y));
    const f = fibValues(n);
    const memo = new Map<number, number>();
    const shown = new Set<string>();
    const labels = new Map<string, string>();
    const doneIds: string[] = [];
    let calls = 0;
    let hits = 0;
    const scene = (): SceneState => {
      const s = callScene(root, shown, pos, labels, "");
      const y = depth + 1.6;
      const memoRow: SceneNode[] = [
        caption("memo", "memo", -1.2, y),
        ...Array.from({ length: Math.max(0, n - 1) }, (_, i): SceneNode => {
          const m = i + 2;
          return { id: `m${m}`, label: memo.has(m) ? `${m}→${memo.get(m)}` : `${m}→?`, x: i, y };
        }),
      ];
      return {
        nodes: [...s.nodes, ...memoRow],
        edges: s.edges,
        alt: `Call tree for fib(${n}) with a memo: ${shown.size} calls so far. Memo: ${
          [...memo.entries()].map(([a, b]) => `fib(${a}) = ${b}`).join(", ") || "empty"
        }.`,
      };
    };
    const c = () => ({ calls, hits });
    const go = function* (node: CallNode, path: CallNode[]): Generator<Yield> {
      shown.add(node.id);
      calls++;
      const m = k.get(node.id) ?? 0;
      const trail = path.map((x) => hl(x.id, "evidence"));
      const stack = (now: string) =>
        framesOf(
          path,
          node,
          (_d, x) => `fib(${k.get(x.id) ?? 0})`,
          (child) => `waiting for fib(${k.get(child.id) ?? 0})`,
          now,
        );

      if (hitIds.has(node.id)) {
        hits++;
        labels.set(node.id, `f(${m})=${f[m]}`);
        doneIds.push(node.id);
        yield {
          line: 3,
          narration: `fib(${m}) is already in the memo: ${f[m]}. No recursion needed.`,
          state: scene(),
          vars: { n: m, calls, hits },
          highlights: [...trail, hl(`m${m}`, "compare", "hit"), hl(node.id, "change", "memo")],
          counters: c(),
          action: onStack("record", `node.${node.id}`, stack(`memo hit: ${f[m]}`)),
        };
        return;
      }
      yield {
        line: m < 2 ? 2 : 4,
        narration:
          m < 2 ? `fib(${m}) is a base case: ${m}.` : `fib(${m}) is not in the memo yet: recurse.`,
        state: scene(),
        vars: { n: m, calls, hits },
        highlights: [
          ...trail,
          ...doneIds.map((id) => hl(id, "done")),
          hl(node.id, m < 2 ? "change" : "active"),
        ],
        counters: c(),
        action: onStack(
          "call",
          `node.${node.id}`,
          stack(m < 2 ? `base case: ${m}` : "not in the memo: recurse"),
        ),
      };
      for (const ch of node.children) yield* go(ch, [...path, node]);
      labels.set(node.id, `f(${m})=${f[m]}`);
      doneIds.push(node.id);
      if (m >= 2) {
        memo.set(m, f[m] ?? 0);
        yield {
          line: 5,
          narration: `fib(${m}) = ${f[m - 1]} + ${f[m - 2]} = ${f[m]}. Save it in the memo.`,
          state: scene(),
          vars: { n: m, calls, hits },
          highlights: [...trail, hl(node.id, "change"), hl(`m${m}`, "change", "saved")],
          counters: c(),
          action: onStack(
            "return",
            `node.${node.id}`,
            stack(`${f[m - 1]} + ${f[m - 2]} = ${f[m]}, saved`),
          ),
        };
      }
    };
    yield* go(root, []);
    yield {
      line: 6,
      narration: `fib(${n}) = ${f[n]} in ${calls} calls (${hits} memo hit${hits === 1 ? "" : "s"}): each argument is worked out once.`,
      state: scene(),
      vars: { answer: f[n] ?? 0, calls, hits },
      highlights: doneIds.map((id) => hl(id, "done")),
      counters: c(),
      action: onStack("finish", "", []),
    };
  },
};

const fibTableCode = [
  "function fib(n: number): number {",
  "  const dp = [0, 1];",
  "  for (let i = 2; i <= n; i++) {",
  "    dp[i] = dp[i - 1] + dp[i - 2];",
  "  }",
  "  return dp[n];",
  "}",
];

/** Bottom-up table: fill fib(0), fib(1), ... left to right, no recursion at all. */
export const fibTable: Algorithm<number, SceneState> = {
  meta: {
    id: "fibonacci-table",
    topic: "dynamic-programming",
    title: "Fibonacci 3: bottom-up table",
    complexity: { time: "O(n)", space: "O(n), or O(1) keeping two values" },
    code: { language: "ts", lines: fibTableCode },
  },
  *run(n): Generator<Yield, void, undefined> {
    const dp: (number | undefined)[] = [0, 1];
    let additions = 0;
    const scene = (): SceneState => ({
      nodes: [
        ...Array.from({ length: n + 1 }, (_, i) => caption(`i${i}`, String(i), i, -0.7)),
        ...Array.from({ length: n + 1 }, (_, i): SceneNode => ({
          id: `d${i}`,
          label: dp[i] === undefined ? "" : String(dp[i]),
          x: i,
          y: 0,
        })),
      ],
      edges: [],
      alt: `Table dp[0..${n}]: ${dp.map((v) => v ?? "?").join(", ")}.`,
    });
    yield {
      line: 2,
      narration: "The two base cases go in first: dp[0] = 0 and dp[1] = 1.",
      state: scene(),
      vars: { i: null },
      highlights: [hl("d0", "change"), ...(n >= 1 ? [hl("d1", "change")] : [])],
      counters: { additions },
    };
    for (let i = 2; i <= n; i++) {
      dp[i] = (dp[i - 1] ?? 0) + (dp[i - 2] ?? 0);
      additions++;
      yield {
        line: 4,
        narration: `dp[${i}] = dp[${i - 1}] + dp[${i - 2}] = ${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}.`,
        state: scene(),
        vars: { i },
        highlights: [
          hl(`d${i - 1}`, "compare", "i-1"),
          hl(`d${i - 2}`, "compare", "i-2"),
          hl(`d${i}`, "change", "i"),
        ],
        counters: { additions },
        action: {
          verb: "fill",
          targets: [`node.d${i}`, `node.d${i - 1}`, `node.d${i - 2}`],
          detail: { value: dp[i] ?? 0, terms: [dp[i - 1] ?? 0, dp[i - 2] ?? 0], rule: "sum" },
        },
      };
    }
    yield {
      line: 6,
      narration: `fib(${n}) = ${dp[n]}: ${additions} addition${additions === 1 ? "" : "s"}, one per cell.`,
      state: scene(),
      vars: { answer: dp[n] ?? 0 },
      highlights: [hl(`d${n}`, "done", "answer")],
      counters: { additions },
    };
  },
};

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type CoinInput = {
  coins: number[];
  amount: number;
};

const coinCode = [
  "function coinChange(coins: number[], amount: number) {",
  "  const dp = new Array(amount + 1).fill(Infinity);",
  "  dp[0] = 0;",
  "  for (let a = 1; a <= amount; a++) {",
  "    for (const c of coins) {",
  "      if (c <= a && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;",
  "    }",
  "  }",
  "  return dp[amount] === Infinity ? -1 : dp[amount];",
  "}",
];

/** Fewest coins for every amount up to the target, each built from a smaller amount. */
/** JSON has no ∞: an unreachable amount travels as null. */
const fin = (v: number | undefined) => (v === undefined || v === Infinity ? null : v);

export const coinChange: Algorithm<CoinInput, SceneState> = {
  meta: {
    id: "coin-change",
    topic: "dynamic-programming",
    title: "Coin change (fewest coins)",
    complexity: { time: "O(amount × coins)", space: "O(amount)" },
    code: { language: "ts", lines: coinCode },
  },
  *run({ coins, amount }): Generator<Yield, void, undefined> {
    const PER_ROW = 8;
    const dp: number[] = Array.from({ length: amount + 1 }, (_, a) => (a === 0 ? 0 : Infinity));
    const pick: number[] = Array.from({ length: amount + 1 }, () => 0);
    let checks = 0;
    const where = (a: number) => ({ x: a % PER_ROW, y: Math.floor(a / PER_ROW) * 1.7 });
    const label = (v: number) => (v === Infinity ? "∞" : String(v));
    const scene = (): SceneState => ({
      nodes: dp.flatMap((v, a): SceneNode[] => {
        const p = where(a);
        return [
          caption(`a${a}`, String(a), p.x, p.y - 0.7),
          { id: `d${a}`, label: label(v), ...p },
        ];
      }),
      edges: [],
      alt: `Fewest coins for amounts 0 to ${amount}: ${dp.map(label).join(", ")}.`,
    });
    yield {
      line: 3,
      narration: `Coins ${coins.join(", ")}. dp[a] = fewest coins that make a. Zero coins make 0; everything else starts at ∞.`,
      state: scene(),
      vars: { a: null },
      highlights: [hl("d0", "change")],
      counters: { checks },
    };
    for (let a = 1; a <= amount; a++) {
      for (const c of coins) {
        if (c > a) continue;
        checks++;
        const via = (dp[a - c] ?? Infinity) + 1;
        const better = via < (dp[a] ?? Infinity);
        const before = dp[a] ?? Infinity;
        if (better) {
          dp[a] = via;
          pick[a] = c;
        }
        yield {
          line: 6,
          narration: better
            ? `A ${c} coin on top of amount ${a - c} (${label(dp[a - c] ?? Infinity)}) makes ${a} with ${via}${before === Infinity ? "" : `, better than ${before}`}.`
            : `A ${c} coin on top of amount ${a - c} would take ${label(via)}; ${label(before)} is already as good.`,
          state: scene(),
          vars: { a, coin: c },
          highlights: [
            hl(`d${a - c}`, "compare", `−${c}`),
            hl(`d${a}`, better ? "change" : "active", "a"),
          ],
          counters: { checks },
          action: {
            verb: "fill",
            targets: [`node.d${a}`, `node.d${a - c}`],
            detail: {
              value: fin(dp[a]),
              terms: [fin(dp[a - c])],
              candidate: fin(via),
              before: fin(before),
              changed: better,
              coin: c,
              rule: "coin",
            },
          },
        };
      }
    }
    const best = dp[amount] ?? Infinity;
    const used: number[] = [];
    const path: Highlight[] = [];
    if (best !== Infinity) {
      for (let a = amount; a > 0; a -= pick[a] ?? a) {
        used.push(pick[a] ?? 0);
        path.push(hl(`d${a}`, "done"));
      }
    }
    yield {
      line: 9,
      narration:
        best === Infinity
          ? `${amount} cannot be made from ${coins.join(", ")}.`
          : `Fewest coins for ${amount}: ${best} (${used.join(" + ")}). Follow each cell's last coin back to 0.`,
      state: scene(),
      vars: { answer: best === Infinity ? -1 : best },
      highlights: best === Infinity ? [hl(`d${amount}`, "fail")] : [...path, hl("d0", "done")],
      counters: { checks },
    };
  },
};

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type LcsInput = {
  a: string;
  b: string;
};

const lcsCode = [
  "function lcs(a: string, b: string) {",
  "  const dp = grid(a.length + 1, b.length + 1, 0);",
  "  for (let i = 1; i <= a.length; i++) {",
  "    for (let j = 1; j <= b.length; j++) {",
  "      dp[i][j] = a[i - 1] === b[j - 1]",
  "        ? dp[i - 1][j - 1] + 1",
  "        : Math.max(dp[i - 1][j], dp[i][j - 1]);",
  "    }",
  "  }",
  "  return dp[a.length][b.length];",
  "}",
];

/** Longest common subsequence: a 2-D table where each cell looks up, left, or diagonally. */
export const lcs: Algorithm<LcsInput, SceneState> = {
  meta: {
    id: "longest-common-subsequence",
    topic: "dynamic-programming",
    title: "Longest common subsequence",
    complexity: { time: "O(m × n)", space: "O(m × n)" },
    code: { language: "ts", lines: lcsCode },
  },
  *run({ a, b }): Generator<Yield, void, undefined> {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => Array.from({ length: n + 1 }, () => 0));
    const filled = new Set<string>();
    let cells = 0;
    const S = 0.85;
    const id = (i: number, j: number) => `d${i}-${j}`;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [
        ...[...b].map((ch, j) => caption(`b${j}`, ch, (j + 1) * S, -0.75)),
        ...[...a].map((ch, i) => caption(`a${i}`, ch, -0.85, (i + 1) * S)),
      ];
      for (let i = 0; i <= m; i++) {
        for (let j = 0; j <= n; j++) {
          const known = i === 0 || j === 0 || filled.has(id(i, j));
          nodes.push({
            id: id(i, j),
            label: known ? String(dp[i]?.[j] ?? 0) : "",
            x: j * S,
            y: i * S,
          });
        }
      }
      return {
        nodes,
        edges: [],
        alt: `Table for "${a}" down the side and "${b}" across the top; ${filled.size} of ${m * n} cells filled.`,
      };
    };
    yield {
      line: 2,
      narration: `dp[i][j] = longest common subsequence of the first i letters of ${a} and the first j of ${b}. Row 0 and column 0 are 0.`,
      state: scene(),
      vars: { i: null, j: null },
      highlights: [],
      counters: { cells },
    };
    for (let i = 1; i <= m; i++) {
      const row = dp[i] ?? [];
      const up = dp[i - 1] ?? [];
      for (let j = 1; j <= n; j++) {
        cells++;
        const same = a[i - 1] === b[j - 1];
        row[j] = same ? (up[j - 1] ?? 0) + 1 : Math.max(up[j] ?? 0, row[j - 1] ?? 0);
        filled.add(id(i, j));
        const from = same ? [id(i - 1, j - 1)] : [id(i - 1, j), id(i, j - 1)];
        yield {
          line: same ? 6 : 7,
          narration: same
            ? `${a[i - 1]} = ${b[j - 1]}: extend the diagonal, ${up[j - 1]} + 1 = ${row[j]}.`
            : `${a[i - 1]} ≠ ${b[j - 1]}: take the better of up (${up[j]}) and left (${row[j - 1]}): ${row[j]}.`,
          state: scene(),
          vars: { i, j },
          highlights: [
            hl(`cap-a${i - 1}`, "active"),
            hl(`cap-b${j - 1}`, "active"),
            ...from.map((f) => hl(f, "compare")),
            hl(id(i, j), "change"),
          ],
          counters: { cells },
          action: {
            verb: "fill",
            targets: [`node.${id(i, j)}`, ...from.map((f) => `node.${f}`)],
            detail: same
              ? { value: row[j] ?? 0, terms: [up[j - 1] ?? 0], rule: "diagonal" }
              : { value: row[j] ?? 0, terms: [up[j] ?? 0, row[j - 1] ?? 0], rule: "max" },
          },
        };
      }
    }
    // Trace back the letters.
    const path: string[] = [];
    let word = "";
    for (let i = m, j = n; i > 0 && j > 0;) {
      if (a[i - 1] === b[j - 1]) {
        path.push(id(i, j));
        word = (a[i - 1] ?? "") + word;
        i--;
        j--;
      } else if ((dp[i - 1]?.[j] ?? 0) >= (dp[i]?.[j - 1] ?? 0)) i--;
      else j--;
    }
    yield {
      line: 10,
      narration: `The answer is ${dp[m]?.[n] ?? 0}${word ? `: "${word}". Walking back, each diagonal step is a shared letter` : ""}.`,
      state: scene(),
      vars: { answer: dp[m]?.[n] ?? 0, subsequence: word },
      highlights: [hl(id(m, n), "done", "answer"), ...path.map((p) => hl(p, "done"))],
      counters: { cells },
    };
  },
};

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type KnapsackInput = {
  weights: number[];
  values: number[];
  capacity: number;
};

const knapCode = [
  "function knapsack(w: number[], v: number[], cap: number) {",
  "  const dp = grid(w.length + 1, cap + 1, 0);",
  "  for (let i = 1; i <= w.length; i++) {",
  "    for (let c = 0; c <= cap; c++) {",
  "      dp[i][c] = dp[i - 1][c];                         // leave item i",
  "      if (w[i - 1] <= c)",
  "        dp[i][c] = Math.max(dp[i][c], dp[i - 1][c - w[i - 1]] + v[i - 1]);  // take it",
  "    }",
  "  }",
  "  return dp[w.length][cap];",
  "}",
];

/** 0/1 knapsack: each row adds one item; each cell asks "leave it, or take it and use less room?". */
export const knapsack: Algorithm<KnapsackInput, SceneState> = {
  meta: {
    id: "knapsack",
    topic: "dynamic-programming",
    title: "0/1 knapsack",
    complexity: { time: "O(items × capacity)", space: "O(items × capacity)" },
    code: { language: "ts", lines: knapCode },
  },
  *run({ weights, values, capacity }): Generator<Yield, void, undefined> {
    const k = weights.length;
    const dp = Array.from({ length: k + 1 }, () => Array.from({ length: capacity + 1 }, () => 0));
    const filled = new Set<string>();
    let cells = 0;
    const S = 0.85;
    const id = (i: number, c: number) => `d${i}-${c}`;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [
        ...Array.from({ length: capacity + 1 }, (_, c) =>
          caption(`c${c}`, String(c), c * S, -0.75),
        ),
        caption("i0", "none", -1.2, 0),
        ...weights.map((w, i) => caption(`i${i + 1}`, `${w}kg $${values[i]}`, -1.2, (i + 1) * S)),
      ];
      for (let i = 0; i <= k; i++) {
        for (let c = 0; c <= capacity; c++) {
          const known = i === 0 || filled.has(id(i, c));
          nodes.push({
            id: id(i, c),
            label: known ? String(dp[i]?.[c] ?? 0) : "",
            x: c * S,
            y: i * S,
          });
        }
      }
      return {
        nodes,
        edges: [],
        alt: `Table of best values: rows are items added so far, columns are capacities 0 to ${capacity}; ${filled.size} cells filled.`,
      };
    };
    yield {
      line: 2,
      narration: `Items (weight, value): ${weights.map((w, i) => `${w}kg $${values[i]}`).join(", ")}. Capacity ${capacity}. With no items, every capacity is worth 0.`,
      state: scene(),
      vars: { item: null, cap: null },
      highlights: [],
      counters: { cells },
    };
    for (let i = 1; i <= k; i++) {
      const w = weights[i - 1] ?? 0;
      const v = values[i - 1] ?? 0;
      const row = dp[i] ?? [];
      const up = dp[i - 1] ?? [];
      for (let c = 0; c <= capacity; c++) {
        cells++;
        const leave = up[c] ?? 0;
        const take = w <= c ? (up[c - w] ?? 0) + v : -1;
        row[c] = Math.max(leave, take);
        filled.add(id(i, c));
        yield {
          line: w <= c ? 7 : 5,
          narration:
            w > c
              ? `Item ${i} (${w}kg) does not fit in ${c}: keep ${leave}.`
              : take > leave
                ? `Capacity ${c}: take item ${i} ($${v}) plus the best for ${c - w} (${up[c - w]}) = ${take}, beats leaving it (${leave}).`
                : `Capacity ${c}: taking item ${i} gives ${take}, leaving it gives ${leave}. Keep ${leave}.`,
          state: scene(),
          vars: { item: i, cap: c },
          highlights: [
            hl(`cap-i${i}`, "active"),
            hl(id(i - 1, c), "compare", "leave"),
            ...(w <= c && w > 0 ? [hl(id(i - 1, c - w), "compare", "take")] : []),
            hl(id(i, c), "change"),
          ],
          counters: { cells },
          action: {
            verb: "fill",
            targets: [
              `node.${id(i, c)}`,
              `node.${id(i - 1, c)}`,
              ...(w <= c ? [`node.${id(i - 1, c - w)}`] : []),
            ],
            detail: {
              value: row[c] ?? 0,
              terms: w <= c ? [leave, up[c - w] ?? 0] : [leave],
              candidate: w <= c ? take : null,
              changed: take > leave,
              rule: "knapsack",
              add: v,
            },
          },
        };
      }
    }
    const chosen: number[] = [];
    const path: Highlight[] = [];
    for (let i = k, c = capacity; i > 0; i--) {
      path.push(hl(id(i, c), "done"));
      if ((dp[i]?.[c] ?? 0) !== (dp[i - 1]?.[c] ?? 0)) {
        chosen.unshift(i);
        c -= weights[i - 1] ?? 0;
      }
    }
    yield {
      line: 10,
      narration: `Best value ${dp[k]?.[capacity] ?? 0}${chosen.length ? `, taking item${chosen.length === 1 ? "" : "s"} ${chosen.join(", ")}` : ""}. Where a cell differs from the one above, that item was taken.`,
      state: scene(),
      vars: { answer: dp[k]?.[capacity] ?? 0, items: chosen.join(",") },
      highlights: [...path, ...chosen.map((i) => hl(`cap-i${i}`, "done"))],
      counters: { cells },
    };
  },
};
