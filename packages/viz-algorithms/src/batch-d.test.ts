import type { Algorithm, Json, SceneState, Trace } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nQueens, permutations, subsets } from "./backtracking/backtracking.js";
import { coinChange, fibMemo, fibRecursion, fibTable, knapsack, lcs } from "./dp/dp.js";
import { intervalScheduling, jumpGame, meetingRooms, mergeIntervals } from "./greedy/greedy.js";

const RUNS = { numRuns: 200 };

function trace<I extends Json>(algo: Algorithm<I, SceneState>, input: I): Trace<SceneState> {
  const t: Trace<SceneState> = {
    version: 1,
    algorithm: algo.meta,
    input,
    steps: [...algo.run(input)].map((s, index) => ({ index, ...s })),
  };
  expect(() => parseTrace(t)).not.toThrow();
  for (const step of t.steps) {
    const ids = new Set(step.state.nodes.map((n) => n.id));
    expect(ids.size, "unique node ids").toBe(step.state.nodes.length);
    for (const h of step.highlights) {
      expect(ids.has(h.target.replace(/^node\./, "")), h.target).toBe(true);
    }
  }
  return t;
}
const last = (t: Trace<SceneState>) => t.steps.at(-1);
const answer = (t: Trace<SceneState>) => last(t)?.vars["answer"];

const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
const fib = (n: number): number => (n < 2 ? n : fib(n - 1) + fib(n - 2));

describe("backtracking", () => {
  it("subsets finds all 2^n subsets, each once", () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.integer({ min: -9, max: 9 }), { maxLength: 4 }), (nums) => {
        const t = trace(subsets, nums);
        expect(last(t)?.vars["found"]).toBe(2 ** nums.length);
        expect(last(t)?.counters["calls"]).toBe(2 ** (nums.length + 1) - 1);
      }),
      RUNS,
    );
  });

  it("permutations finds n! orderings", () => {
    for (let n = 1; n <= 4; n++) {
      const t = trace(
        permutations,
        Array.from({ length: n }, (_, i) => i + 1),
      );
      expect(last(t)?.vars["found"]).toBe(fact(n));
    }
  });

  it("N-Queens returns a valid board, or none for 2 and 3", () => {
    for (let n = 1; n <= 8; n++) {
      const sol = last(trace(nQueens, n))?.vars["solution"];
      if (n === 2 || n === 3) {
        expect(sol).toBe("none");
        continue;
      }
      const cols = String(sol)
        .split(",")
        .map((c) => Number(c) - 1);
      expect(cols).toHaveLength(n);
      for (let a = 0; a < n; a++)
        for (let b = a + 1; b < n; b++) {
          expect(cols[a]).not.toBe(cols[b]);
          expect(Math.abs((cols[a] ?? 0) - (cols[b] ?? 0))).not.toBe(b - a);
        }
    }
  });
});

describe("dynamic programming", () => {
  it("the three Fibonacci versions agree; recursion makes 2·fib(n+1)−1 calls, memo 2n−1", () => {
    for (let n = 1; n <= 7; n++) {
      const rec = trace(fibRecursion, n);
      const memo = trace(fibMemo, n);
      const table = trace(fibTable, n);
      expect(answer(rec)).toBe(fib(n));
      expect(answer(memo)).toBe(fib(n));
      expect(answer(table)).toBe(fib(n));
      expect(last(rec)?.counters["calls"]).toBe(2 * fib(n + 1) - 1);
      expect(last(memo)?.counters["calls"]).toBe(Math.max(1, 2 * n - 1));
    }
  });

  it("coin change matches a reference", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 10 }), { minLength: 1, maxLength: 4 }),
        fc.integer({ min: 1, max: 20 }),
        (coins, amount) => {
          const dp = [0, ...Array.from({ length: amount }, () => Infinity)];
          for (let a = 1; a <= amount; a++)
            for (const c of coins) if (c <= a) dp[a] = Math.min(dp[a] ?? 0, (dp[a - c] ?? 0) + 1);
          const ref = dp[amount] === Infinity ? -1 : dp[amount];
          expect(answer(trace(coinChange, { coins, amount }))).toBe(ref);
        },
      ),
      RUNS,
    );
  });

  it("LCS length matches a reference and the word is common to both", () => {
    const word = fc.stringMatching(/^[A-D]{1,7}$/);
    fc.assert(
      fc.property(word, word, (a, b) => {
        const memo = new Map<string, number>();
        const ref = (i: number, j: number): number => {
          if (i === a.length || j === b.length) return 0;
          const k = `${i},${j}`;
          const hit = memo.get(k);
          if (hit !== undefined) return hit;
          const v = a[i] === b[j] ? 1 + ref(i + 1, j + 1) : Math.max(ref(i + 1, j), ref(i, j + 1));
          memo.set(k, v);
          return v;
        };
        const t = trace(lcs, { a, b });
        expect(answer(t)).toBe(ref(0, 0));
        const sub = String(last(t)?.vars["subsequence"]);
        expect(sub.length).toBe(ref(0, 0));
        const isSub = (s: string, w: string) => {
          let k = 0;
          for (const ch of w) if (ch === s[k]) k++;
          return k === s.length;
        };
        expect(isSub(sub, a) && isSub(sub, b)).toBe(true);
      }),
      RUNS,
    );
  });

  it("knapsack matches brute force", () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.integer({ min: 1, max: 10 }), fc.integer({ min: 1, max: 30 })), {
          minLength: 1,
          maxLength: 5,
        }),
        fc.integer({ min: 1, max: 10 }),
        (items, capacity) => {
          let best = 0;
          for (let mask = 0; mask < 1 << items.length; mask++) {
            let w = 0;
            let v = 0;
            items.forEach(([iw, iv], i) => {
              if (mask & (1 << i)) {
                w += iw;
                v += iv;
              }
            });
            if (w <= capacity) best = Math.max(best, v);
          }
          const t = trace(knapsack, {
            weights: items.map((i) => i[0]),
            values: items.map((i) => i[1]),
            capacity,
          });
          expect(answer(t)).toBe(best);
          const chosen = String(last(t)?.vars["items"]).split(",").filter(Boolean).map(Number);
          const weight = chosen.reduce((s, i) => s + (items[i - 1]?.[0] ?? 0), 0);
          const value = chosen.reduce((s, i) => s + (items[i - 1]?.[1] ?? 0), 0);
          expect(weight).toBeLessThanOrEqual(capacity);
          expect(value).toBe(best);
        },
      ),
      RUNS,
    );
  });
});

describe("greedy and intervals", () => {
  const ivs = fc
    .array(
      fc
        .tuple(fc.integer({ min: 0, max: 15 }), fc.integer({ min: 1, max: 6 }))
        .map(([s, len]) => [s, Math.min(16, s + len)] as [number, number]),
      { minLength: 1, maxLength: 7 },
    )
    .filter((a) => a.every(([s, e]) => s < e));

  it("jump game matches a reference", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 1, maxLength: 10 }),
        (nums) => {
          const ok = new Array<boolean>(nums.length).fill(false);
          ok[0] = true;
          for (let i = 0; i < nums.length; i++)
            if (ok[i])
              for (let j = 1; j <= (nums[i] ?? 0) && i + j < nums.length; j++) ok[i + j] = true;
          expect(answer(trace(jumpGame, nums))).toBe(ok[nums.length - 1] ? "yes" : "no");
        },
      ),
      RUNS,
    );
  });

  it("interval scheduling picks the maximum number of non-overlapping intervals", () => {
    fc.assert(
      fc.property(ivs, (intervals) => {
        let best = 0;
        for (let mask = 0; mask < 1 << intervals.length; mask++) {
          const pick = intervals.filter((_, i) => mask & (1 << i)).sort((a, b) => a[0] - b[0]);
          if (pick.every((iv, k) => k === 0 || iv[0] >= (pick[k - 1]?.[1] ?? 0)))
            best = Math.max(best, pick.length);
        }
        expect(answer(trace(intervalScheduling, { intervals }))).toBe(best);
      }),
      RUNS,
    );
  });

  it("merge intervals matches a reference", () => {
    fc.assert(
      fc.property(ivs, (intervals) => {
        const covered = new Set<number>();
        // Half-open cells cover the inside; endpoints that touch also merge, so mark both.
        for (const [s, e] of intervals) for (let x = s * 2; x <= e * 2; x++) covered.add(x);
        const out: string[] = [];
        for (let x = 0; x <= 34; x++) {
          if (covered.has(x) && !covered.has(x - 1)) {
            let y = x;
            while (covered.has(y + 1)) y++;
            out.push(`${x / 2}–${y / 2}`);
          }
        }
        expect(answer(trace(mergeIntervals, { intervals }))).toBe(out.join(", "));
      }),
      RUNS,
    );
  });

  it("meeting rooms equals the most meetings running at once", () => {
    fc.assert(
      fc.property(ivs, (intervals) => {
        let most = 0;
        for (let t = 0; t <= 16; t += 0.5) {
          most = Math.max(most, intervals.filter(([s, e]) => s <= t && t < e).length);
        }
        expect(answer(trace(meetingRooms, { intervals }))).toBe(most);
      }),
      RUNS,
    );
  });
});
